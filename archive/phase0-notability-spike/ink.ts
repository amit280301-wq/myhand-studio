import {
  LineCapStyle,
  LineJoinStyle,
  PDFName,
  PDFString,
  lineTo,
  moveTo,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingRgbColor,
  stroke as strokePath,
  type PDFOperator,
  type PDFPage,
} from "pdf-lib";
import { boundingBox } from "../../src/core/geometry/bbox";
import { MAX_WIDTH_FACTOR } from "../../src/core/geometry/outline";
import type { Rgb, SceneStroke } from "../../src/core/types";
import { outlineOperators, round } from "../../src/core/pdf/flat";

/** How many strokes share one annotation, i.e. what an editor treats as one object. */
export type Granularity = "stroke" | "glyph" | "word";

/**
 * What the annotation's appearance stream (/AP) draws:
 * - none: no /AP, the viewer draws from /InkList itself
 * - line: constant-width line, the same thing /InkList describes
 * - outline: pressure-shaped outline, which /InkList cannot express
 */
export type Appearance = "none" | "line" | "outline";

export interface InkOptions {
  granularity: Granularity;
  appearance: Appearance;
  /** Written to /M and /CreationDate. A parameter, so output is reproducible. */
  date: Date;
  /** Prefix of each annotation's unique name (/NM). */
  idPrefix: string;
  /** Draws the appearance in another colour than /C. Diagnostic use only. */
  appearanceColor?: Rgb;
}

/**
 * Adds strokes to a page as /Ink annotations. O(n) time and space in points.
 *
 * /InkList holds only x,y and an annotation has a single width, so pressure is
 * lost there; only an "outline" appearance can still show it.
 */
export function addInkAnnotations(
  page: PDFPage,
  strokes: readonly SceneStroke[],
  options: InkOptions,
): void {
  groupStrokes(strokes, options.granularity).forEach((group, index) => {
    addInkAnnotation(page, group, `${options.idPrefix}-${index}`, options);
  });
}

export function groupStrokes(
  strokes: readonly SceneStroke[],
  granularity: Granularity,
): SceneStroke[][] {
  if (granularity === "stroke") return strokes.map((s) => [s]);
  const groups = new Map<number, SceneStroke[]>();
  for (const s of strokes) {
    const key = granularity === "word" ? s.wordId : s.glyphId;
    const group = groups.get(key);
    if (group) group.push(s);
    else groups.set(key, [s]);
  }
  return [...groups.values()];
}

function addInkAnnotation(
  page: PDFPage,
  strokes: readonly SceneStroke[],
  name: string,
  { appearance, date, appearanceColor }: InkOptions,
): void {
  const { context } = page.doc;
  const height = page.getHeight();
  const first = strokes[0]!;
  const maxWidth = Math.max(...strokes.map((s) => s.width));
  // Half the widest possible line, plus 1 pt for antialiasing.
  const pad = (maxWidth * MAX_WIDTH_FACTOR) / 2 + 1;
  const box = boundingBox(strokes.map((s) => s.points), pad);
  const rect = [box.minX, height - box.maxY, box.maxX, height - box.minY].map(round);

  const annotation = context.obj({
    Type: "Annot",
    Subtype: "Ink",
    Rect: rect,
    InkList: strokes.map((s) => s.points.flatMap(([x, y]) => [round(x), round(height - y)])),
    C: [...first.color],
    BS: { Type: "Border", W: first.width, S: "S" },
    F: 4, // Print
    P: page.ref,
    NM: PDFString.of(name),
    T: PDFString.of("MyHand"),
    M: PDFString.fromDate(date),
    CreationDate: PDFString.fromDate(date),
  });

  if (appearance !== "none") {
    const operators =
      appearance === "outline"
        ? outlineOperators(strokes, height, appearanceColor)
        : lineOperators(strokes, height, appearanceColor);
    // BBox equals Rect, so the viewer maps the form onto the page unchanged.
    const form = context.formXObject(operators, { BBox: rect, Resources: {} });
    annotation.set(PDFName.of("AP"), context.obj({ N: context.register(form) }));
  }

  page.node.addAnnot(context.register(annotation));
}

function lineOperators(
  strokes: readonly SceneStroke[],
  pageHeight: number,
  colorOverride?: Rgb,
): PDFOperator[] {
  return strokes.flatMap((s) => [
    setStrokingRgbColor(...(colorOverride ?? s.color)),
    setLineWidth(s.width),
    setLineCap(LineCapStyle.Round),
    setLineJoin(LineJoinStyle.Round),
    ...s.points.map(([x, y], i) => (i === 0 ? moveTo : lineTo)(round(x), round(pageHeight - y))),
    strokePath(),
  ]);
}
