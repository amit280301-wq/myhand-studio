import { strokeOutline, type CubicPath } from "../geometry/outline";
import type { Stroke } from "../handwriting/types";
import type { Box, Point, Rgb } from "../types";

/** Page space is PDF points, origin top-left, y down. */
export interface Scene {
  ink: Rgb;
  /** Pictures used by the pages, by id, so that repeated ones are stored once. */
  images: Readonly<Record<string, ImageAsset>>;
  pages: ScenePage[];
  warnings: LayoutWarning[];
}

/** An encoded picture and its size in pixels. */
export interface ImageAsset {
  mime: "image/png" | "image/jpeg";
  data: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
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
  | { kind: "grid"; top: number; spacing: number }
  /** A picture that covers the page; what sticks out of `box` is cut off by the page. */
  | { kind: "image"; image: string; box: Box };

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

export const DRAWN = "drawn";

export interface GlyphItem extends PlacedItem {
  kind: "glyph";
  /** `DRAWN` for strokes made to size, such as fraction bars; `char` is then only a name. */
  variantId: string;
  /** In glyph units, or points for drawn strokes; `transform` takes them to page space. */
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

/** A picture on the paper, such as the question. Its proportions match `box`. */
export interface ImageItem {
  kind: "image";
  id: string;
  /** Key in `Scene.images`. */
  image: string;
  box: Box;
}

export type SceneItem = GlyphItem | PlaceholderItem | ImageItem;

export interface LayoutWarning {
  /** "unknown-command": LaTeX that was written out as its name. */
  kind: "missing-glyph" | "unknown-command";
  /** The character, or the command with its backslash. */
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
