import {
  appendBezierCurve,
  closePath,
  fill,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  setFillingRgbColor,
  type PDFOperator,
  type PDFPage,
} from "pdf-lib";
import { strokeOutline, type CubicPath } from "../geometry/outline";
import type { Rgb, SceneStroke } from "../types";

/** PDF numbers don't need more than 1/1000 pt; rounding keeps files small. */
export const round = (n: number): number => Math.round(n * 1000) / 1000;

/** Operators that fill each stroke's pressure-shaped outline. */
export function outlineOperators(
  strokes: readonly SceneStroke[],
  pageHeight: number,
  colorOverride?: Rgb,
): PDFOperator[] {
  return strokes.flatMap((stroke) => [
    setFillingRgbColor(...(colorOverride ?? stroke.color)),
    ...pathOperators(strokeOutline(stroke.points, stroke.width), pageHeight),
    fill(),
  ]);
}

/** Adds a closed shape to the current path, without painting it. */
export function pathOperators({ start, curves }: CubicPath, pageHeight: number): PDFOperator[] {
  const flip = (y: number): number => round(pageHeight - y);
  return [
    moveTo(round(start[0]), flip(start[1])),
    ...curves.map(({ c1, c2, end }) =>
      appendBezierCurve(
        round(c1[0]), flip(c1[1]),
        round(c2[0]), flip(c2[1]),
        round(end[0]), flip(end[1]),
      ),
    ),
    closePath(),
  ];
}

/** Draws strokes into the page content: looks right everywhere, not editable as ink. */
export function drawFlatStrokes(page: PDFPage, strokes: readonly SceneStroke[]): void {
  page.pushOperators(
    pushGraphicsState(),
    ...outlineOperators(strokes, page.getHeight()),
    popGraphicsState(),
  );
}
