import { applyHomography, homographyFrom, type Homography } from "../../geometry/homography";
import type { XY } from "../../geometry/spline";
import type { SamplePoint } from "../../types";
import { MARK_CENTERS, SHEET_LAYOUT_VERSION, SHEET_PAGES, type SheetPage } from "../calibration/layout";
import { normalizeStrokes } from "../normalize";
import type { GlyphVariant, Stroke } from "../types";
import { toGray, type RgbaImage } from "./bitmap";
import { strokesFromRaster } from "./raster";
import { fullPageMapping, registerSheet } from "./register";
import { correctSheetBaseline } from "./sheetBaseline";
import { assignStrokes } from "./vector";

export interface SheetInput {
  image: RgbaImage;
  /** Pen strokes found in the file, in the pixel coordinates of `image`. */
  strokes?: readonly Stroke[];
  /** Used when the page code cannot be read: the page the user says this is. */
  assumePage?: number;
  /** Makes variant ids unique. */
  idPrefix: string;
}

export interface ExtractedGlyph {
  char: string;
  attempt: number;
  variant: GlyphVariant;
  /** The ink reaches the edge of its box, so part of it may be cut off. */
  touchesEdge: boolean;
}

export type ExtractResult =
  | { ok: true; page: SheetPage; glyphs: ExtractedGlyph[] }
  | { ok: false; reason: "unrecognized" | "wrong-version" };

/** Reads a filled calibration sheet. Cells with vector strokes use them, others the image. */
export function extractSheet({ image, strokes = [], assumePage, idPrefix }: SheetInput): ExtractResult {
  const gray = toGray(image);
  const registration = registerSheet(gray);
  if (registration && registration.code.version !== SHEET_LAYOUT_VERSION) return { ok: false, reason: "wrong-version" };
  const page = SHEET_PAGES[registration?.code.pageIndex ?? assumePage ?? -1];
  if (!page) return { ok: false, reason: "unrecognized" };

  const toImage = registration?.toImage ?? fullPageMapping(image.width, image.height);
  const vector = assignStrokes(mapStrokes(strokes, invert(toImage)), page.cells);
  const glyphs = page.cells.flatMap((cell): ExtractedGlyph[] => {
    const found = vector.get(cell) ?? strokesFromRaster(gray, toImage, cell);
    const id = `${idPrefix}-${cell.char}-${cell.attempt}`;
    const variant = normalizeStrokes(found, cell.guides, { id, source: "sheet" });
    if (!variant) return [];
    const { minX, minY, maxX, maxY } = cell.box;
    const margin = 2.6;
    const touchesEdge = found.some((stroke) =>
      stroke.some(([x, y]) => x < minX + margin || x > maxX - margin || y < minY + margin || y > maxY - margin),
    );
    return [{ char: cell.char, attempt: cell.attempt, variant, touchesEdge }];
  });
  return { ok: true, page, glyphs: correctSheetBaseline(glyphs) };
}

const mapStrokes = (strokes: readonly Stroke[], map: Homography): Stroke[] =>
  strokes.map((stroke) =>
    stroke.map(([x, y, p, t]): SamplePoint => [...applyHomography(map, [x, y]), p, t]),
  );

function invert(toImage: Homography): Homography {
  const corners: readonly XY[] = MARK_CENTERS;
  const inverse = homographyFrom(corners.map((c) => applyHomography(toImage, c)), corners);
  if (!inverse) throw new Error("extractSheet: degenerate page mapping");
  return inverse;
}
