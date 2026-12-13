import { strokeOutline, type CubicPath } from "../geometry/outline";
import type { Stroke } from "../handwriting/types";
import type { Box, Point, Rgb } from "../types";

/** Page space is PDF points, origin top-left, y down. */
export interface Scene {
  ink: Rgb;
  pages: ScenePage[];
  warnings: LayoutWarning[];
}

export interface ScenePage {
  width: number;
  height: number;
  background: PageBackground;
  items: SceneItem[];
}

export type PageBackground =
  | { kind: "blank" }
  /** Lines at `top`, `top + spacing`, ... */
  | { kind: "ruled"; top: number; spacing: number }
  | { kind: "grid"; top: number; spacing: number };

/** Maps (x, y) to (a*x + c*y + e, b*x + d*y + f), as in SVG and PDF. */
export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

interface PlacedItem {
  /** Unique within the scene. */
  id: string;
  char: string;
  /** Words are numbered through the whole scene in reading order. */
  word: number;
  /** Line number within the page. */
  line: number;
}

export interface GlyphItem extends PlacedItem {
  kind: "glyph";
  variantId: string;
  /** In glyph units; `transform` takes them to page space. */
  strokes: readonly Stroke[];
  transform: Matrix;
  /** Nominal pen width in points. */
  penWidth: number;
  /** Ink intensity, 0..1. */
  opacity: number;
}

/** Stands where a character the profile cannot write should be. */
export interface PlaceholderItem extends PlacedItem {
  kind: "placeholder";
  box: Box;
}

export type SceneItem = GlyphItem | PlaceholderItem;

export interface LayoutWarning {
  kind: "missing-glyph";
  char: string;
  count: number;
}

/** Filled outlines in page space. Preview and export must both draw glyphs with this. */
export function glyphOutlines({ strokes, transform, penWidth }: GlyphItem): CubicPath[] {
  const [a, b, c, d, e, f] = transform;
  return strokes.map((stroke) =>
    strokeOutline(
      stroke.map(([x, y, p]): Point => [a * x + c * y + e, b * x + d * y + f, p]),
      penWidth,
    ),
  );
}
