import { canonicalChar } from "../handwriting/charset";
import { demoGlyphs } from "../handwriting/demo/demoProfile";
import { mirrorVariant, orientVariant, type Direction } from "../handwriting/orientation";
import { VariantSelector } from "../handwriting/selector";
import type { GlyphVariant, HandwritingProfile } from "../handwriting/types";
import { shrinkToFit, type MathBox } from "../math/box";
import { layoutMath, penFactor } from "../math/layout";
import { parseMath, unknownCommands } from "../math/parser";
import { createRng, hashString, type Rng } from "../random/prng";
import { MATH_CHAR, directionAt, findWords, mirroredAt, type BidiText } from "./bidi";
import type { Paragraph } from "./inlineMath";
import { lineage, randomKey } from "./itemId";
import type { LayoutOptions } from "./options";

/** A character with its variant and jitter chosen, but not its position. */
export interface WrittenGlyph {
  char: string;
  /** Null when neither the profile nor the starter handwriting can write this character. */
  variant: GlyphVariant | null;
  /** Direction of the text around it. */
  direction: Direction;
  /** The profile lacks the mirror image that belongs here, so `char` itself is drawn flipped. */
  flipped: boolean;
  /** Points per glyph unit. */
  scale: number;
  /** Horizontal shear and rotation, in radians. */
  slant: number;
  rotation: number;
  /** Baseline offset in points, positive is down. */
  dy: number;
  penWidth: number;
  opacity: number;
  /** Space on the line in points. A variant of another width is centred in it. */
  advance: number;
}

/** A part of a word; `index` is its place in the bidi text. */
export type ShapedPiece = { id: string; index: number; length: number; advance: number } & (
  | { kind: "glyph"; glyph: WrittenGlyph }
  /** A space inside an expression that stays on one line. */
  | { kind: "space" }
  | { kind: "math"; box: MathBox }
);

export interface ShapedWord {
  pieces: ShapedPiece[];
  width: number;
  /** Space before this word when it does not start a line. */
  gap: number;
}

/** What the characters of one word (or formula) have in common. */
export interface Hand {
  size: number;
  slant: number;
  dy: number;
  pen: number;
  opacity: number;
}

export interface WriteOptions {
  /** Relative to the normal text. */
  size?: number;
  direction?: Direction;
  /** The character to write instead in right-to-left text, e.g. the opposite bracket. */
  mirrored?: string | null;
}

/** Glyph units. */
const PLACEHOLDER_ADVANCE = 0.8;
const WORD_GAP = 0.62;
const EXPRESSION_GAP = 0.5;

/** Turns text into glyphs. Keeps the variant history, so use one Shaper per document. */
export class Shaper {
  readonly missing = new Map<string, number>();
  /** Characters written with the starter handwriting because the profile lacks them. */
  readonly fallbacks = new Map<string, number>();
  readonly unknownCommands = new Map<string, number>();
  readonly #selector: VariantSelector;
  readonly #profile: HandwritingProfile;
  readonly #options: LayoutOptions;

  constructor(profile: HandwritingProfile, options: LayoutOptions) {
    this.#profile = profile;
    this.#options = options;
    this.#selector = new VariantSelector(options.seed);
  }

  /**
   * Words in logical order. Words wider than `maxWidth` are cut into pieces that fit.
   * `key` selects the random stream; word i gets the id `idPrefix` + i.
   */
  shape({ bidi, formulas }: Paragraph, key: string, idPrefix: string, maxWidth: number): ShapedWord[] {
    let formula = 0;
    return findWords(bidi).flatMap(({ start, end }, i) => {
      const id = `${idPrefix}${i}`;
      const inside = bidi.text.slice(start, end).split(MATH_CHAR).length - 1;
      const sources = formulas.slice(formula, (formula += inside));
      const write = (shaper: Shaper): ShapedWord => shaper.#word(bidi, start, end, id, `${key}/${i}`, sources, maxWidth);
      const word = write(this);
      const fresh = this.#rewriter(lineage(id));
      const pieces = fresh ? write(fresh).pieces.map((piece, at) => intoSlot(piece, word.pieces[at]!)) : word.pieces;
      return splitWide({ ...word, pieces }, maxWidth);
    });
  }

  /** A formula on its own lines. `rowPitch` as in `MathOptions`. */
  display(source: string, key: string, rowPitch: number | null, id = `b${key}/m0`): MathBox {
    return this.#formula(id, lineage(id), (shaper) => shaper.#math(source, key, true, rowPitch));
  }

  /**
   * Writes anew what is in `ids`, or returns null when nothing was asked for. It has its own
   * random streams and variant history, so the rest of the document does not change.
   */
  #rewriter(ids: readonly string[]): Shaper | null {
    const { seed, edits } = this.#options;
    const bumps = ids.flatMap((id) => (edits[id]?.regen ? [`${randomKey(id)}:${edits[id].regen}`] : []));
    return bumps.length > 0 ? new Shaper(this.#profile, { ...this.#options, seed: hashString(`${seed}/${bumps.join("|")}`) }) : null;
  }

  #formula(id: string, owners: readonly string[], write: (shaper: Shaper) => MathBox): MathBox {
    const box = write(this);
    const fresh = this.#rewriter(owners);
    const { parts, ...size } = fresh ? intoBox(write(fresh), box) : box;
    const chosen = parts.map((part, i) => (part.kind === "glyph" ? { ...part, glyph: this.#chosen(part.glyph, `${id}/p${i}`) } : part));
    return { ...size, parts: chosen };
  }

  /** Puts in the variant that the user chose, if the profile still has it. */
  #chosen(glyph: WrittenGlyph, id: string): WrittenGlyph {
    const wanted = this.#options.edits[id]?.variant;
    const variant = wanted === undefined ? undefined : this.#profile.glyphs[glyph.char]?.find((v) => v.id === wanted);
    return variant ? { ...glyph, variant: placed(glyph, variant) } : glyph;
  }

  #math(source: string, key: string, display: boolean, rowPitch: number | null): MathBox {
    const { seed, glyphSize, penWidth, variation } = this.#options;
    const node = parseMath(source);
    for (const command of unknownCommands(node)) count(this.unknownCommands, command);
    const wobble = (variation.slant + variation.baseline) / 2;
    const options = { shaper: this, size: glyphSize, penWidth, wobble, display, rowPitch };
    return layoutMath(node, options, createRng(seed, `math/${key}`));
  }

  /** Every word has its own random stream, so an edit does not change the jitter of other words. */
  #word(bidi: BidiText, start: number, end: number, id: string, key: string, formulas: readonly string[], maxWidth: number): ShapedWord {
    const { seed, variation, glyphSize } = this.#options;
    const rng = createRng(seed, `jitter/${key}`);
    const hand = this.hand(rng);
    const gap = glyphSize * Math.max(0.35, WORD_GAP + rng.gaussian(0.1 * variation.spacing));
    const pieces: ShapedPiece[] = [];
    let index = start;
    let formula = 0;
    for (const raw of bidi.text.slice(start, end)) {
      const at = { index, length: raw.length };
      index += raw.length;
      if (/\p{Cf}/u.test(raw)) continue; // direction marks
      if (raw === MATH_CHAR) {
        const source = formulas[formula] ?? "";
        const mathKey = `${key}/${formula++}`;
        const mathId = `${id}/m${at.index - start}`;
        const write = (shaper: Shaper): MathBox => shrinkToFit(shaper.#math(source, mathKey, false, null), maxWidth);
        const box = this.#formula(mathId, [mathId], write);
        pieces.push({ ...at, id: mathId, kind: "math", box, advance: box.width });
      } else if (/\s/.test(raw)) {
        const advance = glyphSize * Math.max(0.3, EXPRESSION_GAP + rng.gaussian(0.06 * variation.spacing));
        pieces.push({ ...at, id, kind: "space", advance });
      } else {
        const glyphId = `${id}/c${at.index - start}`;
        const facing = { direction: directionAt(bidi, at.index), mirrored: mirroredAt(bidi, at.index, raw) };
        const glyph = this.#chosen(this.write(raw, rng, hand, facing), glyphId);
        pieces.push({ ...at, id: glyphId, kind: "glyph", glyph, advance: glyph.advance });
      }
    }
    return { pieces, width: totalAdvance(pieces), gap };
  }

  hand(rng: Rng): Hand {
    const { variation } = this.#options;
    return {
      size: rng.gaussian(0.025 * variation.size),
      slant: rng.gaussian(0.03 * variation.slant),
      dy: rng.gaussian(0.045 * variation.baseline),
      pen: rng.gaussian(0.03 * variation.strokeWidth),
      opacity: clamp(0.92 + rng.gaussian(0.04 * variation.ink), 0.6, 1),
    };
  }

  /** Writes `raw`, or its mirror image, with the profile or else the starter handwriting. */
  write(raw: string, rng: Rng, hand: Hand, { size = 1, direction = "ltr", mirrored = null }: WriteOptions = {}): WrittenGlyph {
    const { variation, glyphSize, penWidth } = this.#options;
    const { char, variant } = this.#choose(mirrored === null ? [raw] : [mirrored, raw]);
    const place = { char, direction, flipped: mirrored !== null && char !== canonicalChar(mirrored) };
    const base = glyphSize * size;
    const scale = base * clamp(1 + hand.size + rng.gaussian(0.035 * variation.size), 0.75, 1.25);
    return {
      ...place,
      variant: variant && placed(place, variant),
      scale,
      slant: clamp(hand.slant + rng.gaussian(0.025 * variation.slant), -0.3, 0.3),
      rotation: clamp(rng.gaussian(0.018 * variation.slant), -0.12, 0.12),
      dy: base * clamp(hand.dy + rng.gaussian(0.025 * variation.baseline), -0.25, 0.25),
      penWidth: penWidth * penFactor(size) * clamp(1 + hand.pen + rng.gaussian(0.045 * variation.strokeWidth), 0.6, 1.4),
      opacity: clamp(hand.opacity + rng.gaussian(0.035 * variation.ink), 0.6, 1),
      advance: scale * (variant?.advance ?? PLACEHOLDER_ADVANCE),
    };
  }

  #choose(candidates: readonly string[]): { char: string; variant: GlyphVariant | null } {
    const chars = candidates.map(canonicalChar);
    const own = this.#pick(chars, this.#profile.glyphs);
    if (own) return own;
    const fallback = this.#profile.isDemo ? null : this.#pick(chars, demoGlyphs());
    if (fallback) {
      count(this.fallbacks, fallback.char);
      return fallback;
    }
    const char = chars[0]!;
    count(this.missing, char);
    return { char, variant: null };
  }

  #pick(chars: readonly string[], glyphs: HandwritingProfile["glyphs"]): { char: string; variant: GlyphVariant } | null {
    for (const char of chars) {
      const variants = glyphs[char];
      if (variants?.length) return { char, variant: variants[this.#selector.next(char, variants.length)]! };
    }
    return null;
  }
}

/** Turns a stored variant the way it has to face in the text. */
const placed = ({ char, direction, flipped }: Pick<WrittenGlyph, "char" | "direction" | "flipped">, variant: GlyphVariant): GlyphVariant =>
  flipped ? mirrorVariant(variant) : orientVariant(char, variant, direction);

const count = (counts: Map<string, number>, key: string): void => void counts.set(key, (counts.get(key) ?? 0) + 1);

/** Gives a rewritten piece the place of the first version, so that nothing around it moves. */
function intoSlot(piece: ShapedPiece, slot: ShapedPiece): ShapedPiece {
  if (piece.kind === "math" && slot.kind === "math") return { ...piece, box: intoBox(piece.box, slot.box), advance: slot.advance };
  if (piece.kind === "glyph") return { ...piece, glyph: { ...piece.glyph, advance: slot.advance }, advance: slot.advance };
  return slot;
}

function intoBox(box: MathBox, { width, ascent, descent }: MathBox): MathBox {
  const { parts, width: needed } = shrinkToFit(box, width);
  const shift = (width - needed) / 2;
  return { width, ascent, descent, parts: parts.map((part) => ({ ...part, x: part.x + shift })) };
}

/** Cuts a word at its inner spaces if it has any, and between characters otherwise. */
function splitWide(word: ShapedWord, maxWidth: number): ShapedWord[] {
  if (word.pieces.length === 0) return [];
  if (word.width <= maxWidth) return [word];
  if (word.pieces.some((piece) => piece.kind === "space")) {
    const words: ShapedWord[] = [];
    let gap = word.gap;
    let pieces: ShapedPiece[] = [];
    const flush = (): void => {
      if (pieces.length > 0) words.push({ pieces, width: totalAdvance(pieces), gap });
      pieces = [];
    };
    for (const piece of word.pieces) {
      if (piece.kind !== "space") {
        pieces.push(piece);
        continue;
      }
      flush();
      gap = piece.advance;
    }
    flush();
    return words.flatMap((part) => splitWide(part, maxWidth));
  }
  const parts: ShapedPiece[][] = [[]];
  let used = 0;
  for (const piece of word.pieces) {
    if (used + piece.advance > maxWidth && parts.at(-1)!.length > 0) {
      parts.push([]);
      used = 0;
    }
    parts.at(-1)!.push(piece);
    used += piece.advance;
  }
  // No room is left beside a full piece, but the last one can share its line.
  return parts.map((pieces, i) => ({ pieces, width: totalAdvance(pieces), gap: i === 0 ? word.gap : 0 }));
}

const totalAdvance = (pieces: readonly ShapedPiece[]): number => pieces.reduce((sum, p) => sum + p.advance, 0);
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
