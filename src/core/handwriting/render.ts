import { strokeOutline, type CubicPath } from "../geometry/outline";
import type { Point } from "../types";
import type { GlyphVariant } from "./types";

/** Nominal pen width in glyph units. */
export const DEFAULT_PEN_WIDTH = 0.11;

export interface GlyphPlacement {
  /** Left edge of the advance box. */
  x: number;
  baselineY: number;
  /** Size of one glyph unit (the x-height) in target units. */
  scale: number;
  /** In glyph units. */
  penWidth?: number;
}

/** The filled outline of every stroke, in target coordinates (y down). */
export function variantOutlines(
  variant: GlyphVariant,
  { x, baselineY, scale, penWidth = DEFAULT_PEN_WIDTH }: GlyphPlacement,
): CubicPath[] {
  return variant.strokes.map((stroke) =>
    strokeOutline(
      stroke.map(([px, py, pressure]): Point => [x + px * scale, baselineY + py * scale, pressure]),
      penWidth * scale,
    ),
  );
}

/** SVG path data. Fill with the default non-zero rule. */
export function toSvgPath(paths: readonly CubicPath[]): string {
  const pair = ([x, y]: readonly [number, number]): string => `${+x.toFixed(2)} ${+y.toFixed(2)}`;
  return paths
    .map(
      ({ start, curves }) =>
        `M${pair(start)}${curves.map((c) => `C${pair(c.c1)} ${pair(c.c2)} ${pair(c.end)}`).join("")}Z`,
    )
    .join("");
}
