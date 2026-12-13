import { canonicalChar } from "../handwriting/charset";
import { VariantSelector } from "../handwriting/selector";
import type { GlyphVariant, HandwritingProfile } from "../handwriting/types";
import { createRng } from "../random/prng";
import { mirroredAt, type BidiText } from "./bidi";
import type { LayoutOptions } from "./options";

/** A character with its variant and jitter chosen, but not its position. */
export interface ShapedGlyph {
  /** Index in the bidi text. */
  index: number;
  char: string;
  /** Null when the profile cannot write this character. */
  variant: GlyphVariant | null;
  /** Points per glyph unit. */
  scale: number;
  /** Horizontal shear and rotation, in radians. */
  slant: number;
  rotation: number;
  /** Baseline offset in points, positive is down. */
  dy: number;
  penWidth: number;
  opacity: number;
  /** In points. */
  advance: number;
}

export interface ShapedWord {
  glyphs: ShapedGlyph[];
  width: number;
  /** Space before this word when it does not start a line. */
  gap: number;
}

/** Glyph units. */
const PLACEHOLDER_ADVANCE = 0.8;
const WORD_GAP = 0.62;

/** Turns text into glyphs. Keeps the variant history, so use one Shaper per document. */
export class Shaper {
  readonly missing = new Map<string, number>();
  readonly #selector: VariantSelector;
  readonly #profile: HandwritingProfile;
  readonly #options: LayoutOptions;

  constructor(profile: HandwritingProfile, options: LayoutOptions) {
    this.#profile = profile;
    this.#options = options;
    this.#selector = new VariantSelector(options.seed);
  }

  /** Words in logical order. Words wider than `maxWidth` are cut into pieces that fit. */
  shape(bidi: BidiText, key: string, maxWidth: number): ShapedWord[] {
    return [...bidi.text.matchAll(/\S+/g)].flatMap((match, i) =>
      splitWide(this.#word(bidi, match[0], match.index, `${key}/${i}`), maxWidth),
    );
  }

  /** Every word has its own random stream, so an edit does not change the jitter of other words. */
  #word(bidi: BidiText, text: string, start: number, key: string): ShapedWord {
    const { seed, variation, glyphSize, penWidth } = this.#options;
    const rng = createRng(seed, `jitter/${key}`);
    const word = {
      size: rng.gaussian(0.025 * variation.size),
      slant: rng.gaussian(0.03 * variation.slant),
      dy: rng.gaussian(0.045 * variation.baseline),
      pen: rng.gaussian(0.03 * variation.strokeWidth),
      ink: rng.gaussian(0.04 * variation.ink),
    };
    const gap = glyphSize * Math.max(0.35, WORD_GAP + rng.gaussian(0.1 * variation.spacing));
    const glyphs: ShapedGlyph[] = [];
    let index = start;
    for (const raw of text) {
      const at = index;
      index += raw.length;
      if (/\p{Cf}/u.test(raw)) continue; // direction marks
      const { char, variant } = this.#glyph(bidi, at, raw);
      const scale = glyphSize * clamp(1 + word.size + rng.gaussian(0.035 * variation.size), 0.75, 1.25);
      glyphs.push({
        index: at,
        char,
        variant,
        scale,
        slant: clamp(word.slant + rng.gaussian(0.025 * variation.slant), -0.3, 0.3),
        rotation: clamp(rng.gaussian(0.018 * variation.slant), -0.12, 0.12),
        dy: glyphSize * clamp(word.dy + rng.gaussian(0.025 * variation.baseline), -0.25, 0.25),
        penWidth: penWidth * clamp(1 + word.pen + rng.gaussian(0.045 * variation.strokeWidth), 0.6, 1.4),
        opacity: clamp(0.92 + word.ink + rng.gaussian(0.035 * variation.ink), 0.6, 1),
        advance: scale * (variant?.advance ?? PLACEHOLDER_ADVANCE),
      });
    }
    return { glyphs, width: totalAdvance(glyphs), gap };
  }

  #glyph(bidi: BidiText, index: number, raw: string): { char: string; variant: GlyphVariant | null } {
    const plain = canonicalChar(raw);
    const mirrored = mirroredAt(bidi, index, raw);
    const candidates = mirrored === null ? [plain] : [canonicalChar(mirrored), plain];
    for (const char of candidates) {
      const variants = this.#profile.glyphs[char];
      if (variants?.length) return { char, variant: variants[this.#selector.next(char, variants.length)]! };
    }
    const char = candidates[0]!;
    this.missing.set(char, (this.missing.get(char) ?? 0) + 1);
    return { char, variant: null };
  }
}

function splitWide(word: ShapedWord, maxWidth: number): ShapedWord[] {
  if (word.glyphs.length === 0) return [];
  if (word.width <= maxWidth) return [word];
  const pieces: ShapedGlyph[][] = [[]];
  let used = 0;
  for (const glyph of word.glyphs) {
    if (used + glyph.advance > maxWidth && pieces.at(-1)!.length > 0) {
      pieces.push([]);
      used = 0;
    }
    pieces.at(-1)!.push(glyph);
    used += glyph.advance;
  }
  // No room is left beside a full piece, but the last one can share its line.
  return pieces.map((glyphs, i) => ({ glyphs, width: totalAdvance(glyphs), gap: i === 0 ? word.gap : 0 }));
}

const totalAdvance = (glyphs: readonly ShapedGlyph[]): number => glyphs.reduce((sum, g) => sum + g.advance, 0);
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
