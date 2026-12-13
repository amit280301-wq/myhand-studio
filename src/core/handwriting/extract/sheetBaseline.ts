import type { Box } from "../../types";
import { buildVariant } from "../normalize";
import type { GlyphVariant, Stroke } from "../types";

/** Letters that stand on the baseline and are one x-height tall: no ascender, descenders or small marks. */
const BASE_HEBREW = new Set("אבגדהזחטכםמנסעפצרשת");
const DIGITS = new Set("0123456789");
/** With fewer glyphs than this, one odd letter could move the whole sheet. */
const MIN_BASE_VARIANTS = 8;
/**
 * Characters that stand on the baseline on the other sheets. Their heights differ too much
 * to learn the writer's size from them, so these sheets are only moved, never resized.
 */
const SITTING: readonly ReadonlySet<string>[] = [
  "abcdehiklmnorstuvwxz",
  "ABCDEFGHIKLMNOPRSTUVWXYZ",
  "αεικλνοπστυω",
  "+×±≤≥≠≈≡∑∏∀∃∪∩∇∧∨",
  "!?()/\\|#%&@₪",
].map((chars) => new Set(chars));
/** Where the bottom of small marks belongs: full stops on the baseline, comma tails a little below. */
const MARK_BOTTOM: Readonly<Record<string, number>> = { ".": 0, ":": 0, ",": 0.12, ";": 0.12 };
const MIN_SCALE = 0.8;
const MAX_SCALE = 1.25;

interface Written {
  char: string;
  variant: GlyphVariant;
}

/**
 * Moves the baseline to where the writer really wrote, which is often above the printed
 * line. On sheets of Hebrew letters or digits it also makes the writer's own letter height 1.
 * The whole sheet gets the same change, so the differences between variants stay; only
 * full stops, commas and the like are then put in their place.
 */
export function correctSheetBaseline<G extends Written>(glyphs: readonly G[]): G[] {
  return anchorMarks(correctSheet(glyphs));
}

/** Moves every character of `MARK_BOTTOM` to its height, all its variants by the same distance. */
export function anchorMarks<G extends Written>(glyphs: readonly G[]): G[] {
  const shifts = new Map(
    Object.entries(MARK_BOTTOM).flatMap(([mark, bottom]) => {
      const boxes = boxesOf(glyphs, new Set(mark));
      return boxes.length > 0 ? [[mark, median(boxes.map(({ maxY }) => maxY)) - bottom] as const] : [];
    }),
  );
  return glyphs.map((glyph) => {
    const shift = shifts.get(glyph.char);
    return shift === undefined ? glyph : { ...glyph, variant: moveBaseline(glyph.variant, shift, 1) };
  });
}

const boxesOf = (glyphs: readonly Written[], chars: ReadonlySet<string>): Box[] =>
  glyphs.filter(({ char }) => chars.has(char)).map(({ variant }) => variant.box);

function correctSheet<G extends Written>(glyphs: readonly G[]): G[] {
  const enough = (sets: readonly ReadonlySet<string>[]): Box[] | undefined =>
    sets.map((chars) => boxesOf(glyphs, chars)).find((boxes) => boxes.length >= MIN_BASE_VARIANTS);
  const base = enough([BASE_HEBREW, DIGITS]);
  if (!base) {
    const sitting = enough(SITTING);
    if (!sitting) return [...glyphs];
    const shift = median(sitting.map(({ maxY }) => maxY));
    return glyphs.map((glyph) => ({ ...glyph, variant: moveBaseline(glyph.variant, shift, 1) }));
  }
  const baseline = median(base.map(({ maxY }) => maxY));
  const height = median(base.map(({ minY, maxY }) => maxY - minY));
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, 1 / height));
  return glyphs.map((glyph) => ({ ...glyph, variant: moveBaseline(glyph.variant, baseline, scale) }));
}

function moveBaseline(variant: GlyphVariant, baseline: number, scale: number): GlyphVariant {
  const strokes = variant.strokes.map((stroke): Stroke => stroke.map(([x, y, p, t]) => [x * scale, (y - baseline) * scale, p, t]));
  return buildVariant(strokes, variant);
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}
