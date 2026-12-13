import type { GlyphVariant, Stroke } from "./types";

/** Reading direction of the text around a character. */
export type Direction = "rtl" | "ltr";

/** Marks with a tail that leans with the writing direction. */
const TAILED = new Set([",", ";"]);

/**
 * The direction a comma was written for: the tail of a Hebrew comma runs down to the right,
 * of an English one down to the left. Null when it is exactly upright.
 */
export function commaDirection({ strokes }: { strokes: readonly Stroke[] }): Direction | null {
  const lowest = (stroke: Stroke): number => Math.max(...stroke.map(([, y]) => y));
  // The dot of ";" is a stroke of its own, above the tail.
  const tail = strokes.reduce((a, b) => (lowest(b) > lowest(a) ? b : a));
  const top = tail.reduce((a, b) => (b[1] < a[1] ? b : a));
  const bottom = tail.reduce((a, b) => (b[1] > a[1] ? b : a));
  return bottom[0] === top[0] ? null : bottom[0] > top[0] ? "rtl" : "ltr";
}

/** Flips the ink around the middle of its own box; box, bearings and advance stay. */
export function mirrorVariant(variant: GlyphVariant): GlyphVariant {
  const { minX, maxX } = variant.box;
  return { ...variant, strokes: variant.strokes.map((stroke) => stroke.map(([x, y, p, t]) => [minX + maxX - x, y, p, t])) };
}

/** The variant as written in text of this direction: commas lean the right way. */
export function orientVariant(char: string, variant: GlyphVariant, direction: Direction): GlyphVariant {
  const natural = TAILED.has(char) ? commaDirection(variant) : null;
  return natural === null || natural === direction ? variant : mirrorVariant(variant);
}
