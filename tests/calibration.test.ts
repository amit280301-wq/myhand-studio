import { PDFDocument } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, it } from "vitest";
import {
  CODE_BOXES, MARK_CENTERS, SHEET_LAYOUT_VERSION, SHEET_PAGES, decodePageCode, encodePageCode, pagesForGroups,
  type SheetCell,
} from "../src/core/handwriting/calibration/layout";
import { createCalibrationPdf } from "../src/core/handwriting/calibration/pdf";
import { ALL_CHARS, CHAR_GROUPS } from "../src/core/handwriting/charset";
import type { RgbaImage } from "../src/core/handwriting/extract/bitmap";
import { extractSheet, type ExtractedGlyph } from "../src/core/handwriting/extract/extractSheet";
import { correctSheetBaseline } from "../src/core/handwriting/extract/sheetBaseline";
import { joinSegments } from "../src/core/handwriting/extract/vector";
import { TARGET_VARIANTS, type GlyphVariant, type Stroke } from "../src/core/handwriting/types";
import { applyHomography, homographyFrom } from "../src/core/geometry/homography";
import type { XY } from "../src/core/geometry/spline";
import { A4 } from "../src/core/types";
import { readPdfStrokes } from "../src/infra/pdfStrokes";
import { addInkAnnotations } from "../archive/phase0-notability-spike/ink";
import { DATE, cellStrokes, demo, filledSheetPdf, pageIndexOf, renderPdf } from "./helpers/sheets";

/** Largest distance (glyph units) from a point of one glyph to the nearest point of the other. */
function shapeError(a: GlyphVariant, b: GlyphVariant): number {
  const oneWay = (from: GlyphVariant, to: GlyphVariant): number => {
    const targets = to.strokes.flat();
    const shift = to.box.minX - from.box.minX;
    return Math.max(
      ...from.strokes.flat().map(([x, y]) => Math.min(...targets.map((t) => Math.hypot(x + shift - t[0], y - t[1])))),
    );
  };
  return Math.max(oneWay(a, b), oneWay(b, a));
}

/** Compares with the demo glyphs that were written, after the same correction for the writer's size and baseline. */
function expectDemoShapes(glyphs: readonly ExtractedGlyph[], tolerance: number): void {
  const written = correctSheetBaseline(glyphs.map(({ char, attempt }) => ({ char, variant: demo.glyphs[char]![attempt]! })));
  glyphs.forEach(({ char, attempt, variant }, i) => {
    expect(shapeError(variant, written[i]!.variant), `${char} #${attempt}`).toBeLessThan(tolerance);
  });
}

describe("sheet layout", () => {
  it("gives every character 5 cells, inside the page and not overlapping", () => {
    const cells = SHEET_PAGES.flatMap((p) => p.cells);
    expect(cells).toHaveLength(ALL_CHARS.length * TARGET_VARIANTS);
    for (const { cells: onPage } of SHEET_PAGES) {
      for (const { box } of onPage) {
        expect(box.minX).toBeGreaterThan(0);
        expect(box.maxX).toBeLessThan(A4.width);
        expect(box.maxY).toBeLessThan(MARK_CENTERS[2][1] - 6);
        const hits = onPage.filter(
          ({ box: o }) => o.minX < box.maxX - 0.01 && o.maxX > box.minX + 0.01 && o.minY < box.maxY && o.maxY > box.minY,
        );
        expect(hits).toHaveLength(1);
      }
    }
  });

  it("encodes every page number, and rejects damaged codes", () => {
    for (const { index } of SHEET_PAGES) {
      const bits = encodePageCode(index);
      expect(bits).toHaveLength(CODE_BOXES.length);
      expect(decodePageCode(bits)).toEqual({ version: SHEET_LAYOUT_VERSION, pageIndex: index });
      bits.forEach((_, i) => {
        expect(decodePageCode(bits.map((b, k) => (k === i ? 1 - b : b)))).toBeNull();
      });
    }
    expect(decodePageCode(CODE_BOXES.map(() => 0))).toBeNull();
  });
});

describe("calibration PDF", () => {
  it("has one A4 page per sheet, for every group", async () => {
    const groups = CHAR_GROUPS.map((g) => g.id);
    const doc = await PDFDocument.load(await createCalibrationPdf({ groups, guides: false, date: DATE }));
    expect(doc.getPageCount()).toBe(pagesForGroups(groups).length);
    expect(doc.getPage(0).getWidth()).toBeCloseTo(A4.width, 2);
    await expect(createCalibrationPdf({ groups: [], guides: true, date: DATE })).rejects.toThrow();
  });
});

describe("extraction from a picture", () => {
  let image: RgbaImage;
  beforeAll(async () => {
    image = await renderPdf(await filledSheetPdf("hebrew"), 3);
  });

  it("recovers the shape of every letter", () => {
    const result = extractSheet({ image, idPrefix: "t" });
    if (!result.ok) throw new Error(result.reason);
    expect(result.page.group.id).toBe("hebrew");
    expect(result.glyphs).toHaveLength(27 * TARGET_VARIANTS);
    expect(result.glyphs.filter((g) => g.touchesEdge)).toEqual([]);
    expectDemoShapes(result.glyphs, 0.2);
  });

  it.each([90, 180, 270])("reads a page turned by %i degrees", async (rotation) => {
    const turned = await renderPdf(await filledSheetPdf("digits"), 2.5, rotation);
    const result = extractSheet({ image: turned, idPrefix: "t" });
    if (!result.ok) throw new Error(result.reason);
    expect(result.page.group.id).toBe("digits");
    expect(result.glyphs).toHaveLength(10 * TARGET_VARIANTS);
    expectDemoShapes(result.glyphs, 0.2);
  });

  it("reads a dim, unevenly lit photo taken at an angle", () => {
    const photo = photograph(image);
    const result = extractSheet({ image: photo, idPrefix: "t" });
    if (!result.ok) throw new Error(result.reason);
    expect(result.glyphs).toHaveLength(27 * TARGET_VARIANTS);
    expectDemoShapes(result.glyphs, 0.25);
  });

  it("finds nothing on an empty sheet", async () => {
    const pdf = await createCalibrationPdf({ groups: ["latin-lower"], guides: true, date: DATE });
    const result = extractSheet({ image: await renderPdf(pdf, 2.5), idPrefix: "t" });
    expect(result.ok && result.glyphs).toEqual([]);
  });

  it("keeps the smallest dots and commas of a fine pen, at their size and on the baseline", async () => {
    // Every full stop is a single touch of the pen.
    const write = (cell: SheetCell): Stroke[] => {
      const strokes = cellStrokes(cell);
      return cell.char === "." ? [strokes[0]!.slice(0, 1)] : strokes;
    };
    const fine = await renderPdf(await filledSheetPdf("punctuation", write, 0.6), 5);
    const result = extractSheet({ image: fine, idPrefix: "t" });
    if (!result.ok) throw new Error(result.reason);
    const boxes = (char: string) => result.glyphs.filter((g) => g.char === char).map((g) => g.variant.box);
    for (const char of ".,:;'") expect(boxes(char), char).toHaveLength(TARGET_VARIANTS);
    for (const { minX, maxX, minY, maxY } of boxes(".")) {
      expect(Math.max(maxX - minX, maxY - minY)).toBeLessThan(0.1);
      expect(Math.abs(maxY)).toBeLessThan(0.1);
    }
    for (const { variant, char } of result.glyphs) if (":;".includes(char)) expect(variant.strokes.length).toBeGreaterThanOrEqual(2);
    for (const { minY, maxY } of boxes(",")) {
      expect(maxY - minY).toBeLessThan(0.5);
      expect(maxY).toBeGreaterThan(0);
      expect(maxY).toBeLessThan(0.25);
    }
  });

  it("asks which page it is when the marks are missing, and then uses the whole image", () => {
    const data = Uint8ClampedArray.from(image.data);
    // Blank the top 45 points: two corner marks and the page code.
    data.fill(255, 0, image.width * 4 * 45 * 3);
    const cropped = { ...image, data };
    expect(extractSheet({ image: cropped, idPrefix: "t" })).toEqual({ ok: false, reason: "unrecognized" });
    const result = extractSheet({ image: cropped, idPrefix: "t", assumePage: pageIndexOf("hebrew") });
    expect(result.ok && result.glyphs).toHaveLength(27 * TARGET_VARIANTS);
  });
});

describe("extraction from PDF ink", () => {
  const [sheet] = pagesForGroups(["digits"]);
  const strokes = sheet!.cells.flatMap(cellStrokes);

  async function read(pdf: Uint8Array) {
    const image = await renderPdf(pdf, 2);
    const task = getDocument({ data: pdf.slice(), verbosity: 0 });
    const page = await (await task.promise).getPage(1);
    const found = await readPdfStrokes(page, page.getViewport({ scale: 2 }).transform as number[]);
    await task.destroy();
    return { found, result: extractSheet({ image, strokes: found, idPrefix: "t" }) };
  }

  it("uses Ink annotations as they are", async () => {
    const doc = await PDFDocument.load(await createCalibrationPdf({ groups: ["digits"], guides: true, date: DATE }));
    addInkAnnotations(
      doc.getPage(0),
      strokes.map((stroke, i) => ({
        points: stroke.map(([x, y, p]) => [x, y, p] as const), color: [0, 0, 0.6], width: 1.5, wordId: 0, glyphId: i,
      })),
      { granularity: "stroke", appearance: "line", date: DATE, idPrefix: "t" },
    );
    const { found, result } = await read(await doc.save());
    expect(found).toHaveLength(strokes.length);
    expect(result.ok && result.glyphs).toHaveLength(10 * TARGET_VARIANTS);
    if (result.ok) expectDemoShapes(result.glyphs, 0.03);
  });

  it("uses stroked lines, without the sheet's own grid", async () => {
    const doc = await PDFDocument.load(await createCalibrationPdf({ groups: ["digits"], guides: true, date: DATE }));
    for (const stroke of strokes) {
      stroke.slice(1).forEach(([x, y], i) => {
        const [px, py] = stroke[i]!;
        doc.getPage(0).drawLine({ start: { x: px, y: A4.height - py }, end: { x, y: A4.height - y }, thickness: 1.5 });
      });
    }
    const { found, result } = await read(await doc.save());
    expect(found).toHaveLength(strokes.length);
    if (!result.ok) throw new Error(result.reason);
    expectDemoShapes(result.glyphs, 0.03);
  });

  it("finds no strokes in ink saved as filled outlines, and reads the picture instead", async () => {
    const { found, result } = await read(await filledSheetPdf("digits"));
    expect(found).toEqual([]);
    expect(result.ok && result.glyphs).toHaveLength(10 * TARGET_VARIANTS);
    if (result.ok) expectDemoShapes(result.glyphs, 0.2);
  });

  it("joins touching segments and turns width into pressure", () => {
    const joined = joinSegments([
      { points: [[0, 0], [5, 0]], width: 2 },
      { points: [[5, 0], [9, 0]], width: 3 },
      { points: [[50, 0], [60, 0]], width: 2 },
    ]);
    expect(joined.map((s) => s.length)).toEqual([3, 2]);
    expect(joined[0]!.map((p) => p[2])).toEqual([0.5, 0.5, 1]);
  });
});

/** The page seen at an angle on a grey desk, with a shadow across it. */
function photograph(image: RgbaImage): RgbaImage {
  const { width: w, height: h, data } = image;
  const seen: XY[] = [[0.1 * w, 0.05 * h], [0.88 * w, 0.03 * h], [0.97 * w, 0.95 * h], [0.04 * w, 0.97 * h]];
  const toPage = homographyFrom(seen, [[0, 0], [w, 0], [w, h], [0, h]])!;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [px, py] = applyHomography(toPage, [x, y]).map(Math.floor) as [number, number];
      const inside = px >= 0 && px < w && py >= 0 && py < h;
      const light = 0.85 - 0.35 * (x / w);
      for (let k = 0; k < 3; k++) {
        out[(y * w + x) * 4 + k] = (inside ? 30 + 0.88 * data[(py * w + px) * 4 + k]! : 150) * light;
      }
      out[(y * w + x) * 4 + 3] = 255;
    }
  }
  return { width: w, height: h, data: out };
}
