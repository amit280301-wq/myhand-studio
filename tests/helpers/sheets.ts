import { fileURLToPath } from "node:url";
import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createCalibrationPdf } from "../../src/core/handwriting/calibration/pdf";
import { SHEET_PAGES, pagesForGroups, type SheetCell } from "../../src/core/handwriting/calibration/layout";
import type { CharGroupId } from "../../src/core/handwriting/charset";
import { createDemoProfile } from "../../src/core/handwriting/demo/demoProfile";
import { DEFAULT_PEN_WIDTH } from "../../src/core/handwriting/render";
import type { RgbaImage } from "../../src/core/handwriting/extract/bitmap";
import type { Stroke } from "../../src/core/handwriting/types";
import { drawFlatStrokes } from "../../src/core/pdf/flat";
import type { SamplePoint } from "../../src/core/types";

export const DATE = new Date("2026-01-01T00:00:00Z");
export const demo = createDemoProfile("demo", DATE.toISOString());

/** The demo glyph a "user" writes into this cell, in sheet points. */
export function cellStrokes({ char, attempt, box, guides }: SheetCell): Stroke[] {
  const variant = demo.glyphs[char]?.[attempt];
  if (!variant) return [];
  const left = (box.minX + box.maxX) / 2 - (variant.advance * guides.xHeight) / 2;
  return variant.strokes.map((stroke) =>
    stroke.map(([x, y, p, t]): SamplePoint => [left + x * guides.xHeight, guides.baselineY + y * guides.xHeight, p, t]),
  );
}

/** A calibration sheet of one single-page group, filled in with the demo handwriting. `penWidth` is in points. */
export async function filledSheetPdf(
  groupId: CharGroupId, write: (cell: SheetCell) => Stroke[] = cellStrokes, penWidth = DEFAULT_PEN_WIDTH * 15,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(await createCalibrationPdf({ groups: [groupId], guides: true, date: DATE }));
  const strokes = pagesForGroups([groupId])[0]!.cells.flatMap(write);
  drawFlatStrokes(
    doc.getPage(0),
    strokes.map((stroke, i) => ({
      points: stroke.map(([x, y, p]) => [x, y, p] as const),
      color: [0.08, 0.2, 0.7],
      width: penWidth,
      wordId: 0,
      glyphId: i,
    })),
  );
  return doc.save();
}

export async function renderPdf(data: Uint8Array, scale: number, rotation = 0): Promise<RgbaImage & { png: () => Buffer }> {
  const standardFontDataUrl = fileURLToPath(new URL("../../node_modules/pdfjs-dist/standard_fonts/", import.meta.url));
  const task = getDocument({ data: data.slice(), standardFontDataUrl, verbosity: 0 });
  const page = await (await task.promise).getPage(1);
  const viewport = page.getViewport({ scale, rotation });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
  const { width, height } = canvas;
  const image = canvas.getContext("2d").getImageData(0, 0, width, height);
  await task.destroy();
  return { width, height, data: image.data, png: () => canvas.toBuffer("image/png") };
}

export const pageIndexOf = (groupId: CharGroupId): number => SHEET_PAGES.findIndex((p) => p.group.id === groupId);
