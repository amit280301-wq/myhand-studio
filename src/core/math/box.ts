import type { Stroke } from "../handwriting/types";
import type { WrittenGlyph } from "../layout/shape";

/** Something drawn at (x, y) relative to the left end of its box's baseline; y grows downwards. */
export type MathPart =
  | { kind: "glyph"; x: number; y: number; glyph: WrittenGlyph }
  /** Drawn to size rather than taken from the profile. `strokes` are in points. */
  | { kind: "stroke"; x: number; y: number; name: string; strokes: Stroke[]; penWidth: number; opacity: number };

/** A laid-out piece of a formula, in points. Ascent and descent are measured from the baseline. */
export interface MathBox {
  width: number;
  ascent: number;
  descent: number;
  parts: MathPart[];
}

export const emptyBox = (width = 0): MathBox => ({ width, ascent: 0, descent: 0, parts: [] });

/** Combines boxes whose baselines start at the given points. The width covers all of them. */
export function compose(placed: readonly { box: MathBox; x: number; y: number }[], width = 0): MathBox {
  const result = emptyBox(width);
  for (const { box, x, y } of placed) {
    // A box without ink, such as a space, has no height to take into account.
    if (box.parts.length > 0) {
      const first = result.parts.length === 0;
      result.ascent = first ? box.ascent - y : Math.max(result.ascent, box.ascent - y);
      result.descent = first ? box.descent + y : Math.max(result.descent, box.descent + y);
    }
    result.width = Math.max(result.width, x + box.width);
    for (const part of box.parts) result.parts.push({ ...part, x: part.x + x, y: part.y + y });
  }
  return result;
}

/** Shrinks a box that does not fit. Pens do not get thinner as fast as letters get smaller. */
export function shrinkToFit(box: MathBox, maxWidth: number, maxHeight = Infinity): MathBox {
  const k = Math.min(1, maxWidth / box.width, maxHeight / (box.ascent + box.descent));
  if (!(k < 1)) return box;
  const pen = Math.sqrt(k);
  return {
    width: box.width * k,
    ascent: box.ascent * k,
    descent: box.descent * k,
    parts: box.parts.map((part) => {
      const at = { x: part.x * k, y: part.y * k };
      if (part.kind === "stroke") {
        const strokes = part.strokes.map((s) => s.map(([x, y, p, t]): Stroke[number] => [x * k, y * k, p, t]));
        return { ...part, ...at, strokes, penWidth: part.penWidth * pen };
      }
      const { glyph } = part;
      const scaled = { scale: glyph.scale * k, dy: glyph.dy * k, advance: glyph.advance * k };
      return { ...part, ...at, glyph: { ...glyph, ...scaled, penWidth: glyph.penWidth * pen } };
    }),
  };
}
