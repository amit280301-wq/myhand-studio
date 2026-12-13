import { strokeOutline, type CubicPath } from "../geometry/outline";
import type { Stroke } from "../handwriting/types";
import type { Box, Point, Rgb } from "../types";
import type { ItemEdit } from "./edits";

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
  /** Which page break in the text started this page, counted from 0; not set when the text just went on. */
  startedBy?: number;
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
  /** Unique within the scene, see `itemId.ts`. */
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

/** The picture of a question. It is drawn on white, which covers the rules of the paper. Its proportions match `box`. */
export interface ImageItem {
  kind: "image";
  id: string;
  /** Key in `Scene.images`. */
  image: string;
  box: Box;
  /** The edit as it could be carried out: a picture does not leave the page. */
  edit: Required<Pick<ItemEdit, "dx" | "dy" | "scale">>;
}

/** Marker strokes under the ink. All strokes are one fill, so that they do not darken each other. */
export interface HighlightItem {
  kind: "highlight";
  id: string;
  /** In points around the middle of the marked area. */
  strokes: readonly Stroke[];
  transform: Matrix;
  penWidth: number;
  color: Rgb;
  opacity: number;
}

export type SceneItem = GlyphItem | PlaceholderItem | ImageItem | HighlightItem;

const PAINT_ORDER: Readonly<Record<SceneItem["kind"], number>> = { image: 0, highlight: 1, placeholder: 2, glyph: 2 };

/** Items from the paper upwards. Preview and export must all draw in this order. */
export const paintOrder = (items: readonly SceneItem[]): SceneItem[] =>
  [...items].sort((a, b) => PAINT_ORDER[a.kind] - PAINT_ORDER[b.kind]);

export interface LayoutWarning {
  /**
   * "fallback-glyph": not in the profile, so written with the starter handwriting.
   * "unknown-command": LaTeX that was written out as its name.
   */
  kind: "missing-glyph" | "fallback-glyph" | "unknown-command";
  /** The character, or the command with its backslash. */
  char: string;
  count: number;
}

/** Filled outlines in page space. Preview and export must both draw glyphs and highlights with this. */
export function glyphOutlines({ strokes, transform, penWidth }: Pick<GlyphItem, "strokes" | "transform" | "penWidth">): CubicPath[] {
  const [a, b, c, d, e, f] = transform;
  return strokes.map((stroke) =>
    strokeOutline(
      stroke.map(([x, y, p]): Point => [a * x + c * y + e, b * x + d * y + f, p]),
      penWidth,
    ),
  );
}
