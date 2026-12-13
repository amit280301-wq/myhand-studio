import {
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  setLineWidth,
  setStrokingRgbColor,
  stroke,
  type PDFPage,
} from "pdf-lib";

export interface RuledOptions {
  /** Distance between lines, in points. */
  spacing: number;
  /** Distance of the first line from the top of the page, in points. */
  top: number;
}

/** Draws ruled paper into the page content, under any annotations. */
export function drawRuledBackground(page: PDFPage, { spacing, top }: RuledOptions): void {
  const { width, height } = page.getSize();
  page.pushOperators(pushGraphicsState(), setStrokingRgbColor(0.68, 0.8, 0.92), setLineWidth(0.5));
  for (let y = top; y < height; y += spacing) {
    page.pushOperators(moveTo(0, height - y), lineTo(width, height - y));
  }
  page.pushOperators(stroke(), popGraphicsState());
}
