import {
  PDFDocument,
  PDFName,
  fill,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  setFillingRgbColor,
  setGraphicsState,
  setLineWidth,
  setStrokingRgbColor,
  stroke,
  type PDFImage,
  type PDFOperator,
  type PDFPage,
} from "pdf-lib";
import { pageRules, RULE_COLOR, RULE_WIDTH } from "../layout/rules";
import { glyphOutlines, type GlyphItem, type Scene, type ScenePage } from "../layout/scene";
import { pathOperators, round } from "../pdf/flat";
import type { Box, Rgb } from "../types";

/** Ink intensity steps; each one used needs a graphics state in the file. */
const OPACITY_STEPS = 50;

/**
 * The scene as a PDF: glyphs are filled vector outlines, with no fonts.
 * Placeholders for missing characters are left out.
 */
export async function createScenePdf(scene: Scene): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.create();
  doc.setCreator("MyHand Studio");
  const images = new Map<string, PDFImage>();
  for (const [id, { mime, data }] of Object.entries(scene.images)) {
    images.set(id, await (mime === "image/png" ? doc.embedPng(data) : doc.embedJpg(data)));
  }
  for (const source of scene.pages) drawPage(doc, source, scene.ink, images);
  return new Uint8Array(await doc.save());
}

function drawPage(doc: PDFDocument, source: ScenePage, ink: Rgb, images: ReadonlyMap<string, PDFImage>): void {
  const page = doc.addPage([source.width, source.height]);
  const { background } = source;
  if (background.kind === "image") drawImage(page, images.get(background.image)!, background.box);
  else drawRules(page, source);
  for (const item of source.items) {
    if (item.kind === "image") drawImage(page, images.get(item.image)!, item.box);
  }

  const states = new Map<number, PDFName>();
  const opacityState = (opacity: number): PDFName => {
    const step = Math.round(opacity * OPACITY_STEPS);
    let name = states.get(step);
    if (!name) {
      name = page.node.newExtGState("Ink", doc.context.obj({ Type: "ExtGState", ca: step / OPACITY_STEPS }));
      states.set(step, name);
    }
    return name;
  };
  page.pushOperators(pushGraphicsState(), setFillingRgbColor(...ink));
  // One call per glyph: a full page has too many operators for a single argument list.
  for (const item of source.items) {
    if (item.kind === "glyph") page.pushOperators(...glyphOperators(item, source.height, opacityState(item.opacity)));
  }
  page.pushOperators(popGraphicsState());
}

/** One fill for the whole glyph, so that crossing strokes do not darken each other. */
const glyphOperators = (glyph: GlyphItem, pageHeight: number, opacity: PDFName): PDFOperator[] => [
  setGraphicsState(opacity),
  ...glyphOutlines(glyph).flatMap((path) => pathOperators(path, pageHeight)),
  fill(),
];

function drawRules(page: PDFPage, source: ScenePage): void {
  const lines = pageRules(source);
  if (lines.length === 0) return;
  const flip = (y: number): number => round(source.height - y);
  page.pushOperators(
    pushGraphicsState(),
    setStrokingRgbColor(...RULE_COLOR),
    setLineWidth(RULE_WIDTH),
    ...lines.flatMap(({ x1, y1, x2, y2 }) => [moveTo(round(x1), flip(y1)), lineTo(round(x2), flip(y2))]),
    stroke(),
    popGraphicsState(),
  );
}

function drawImage(page: PDFPage, image: PDFImage, { minX, minY, maxX, maxY }: Box): void {
  page.drawImage(image, { x: minX, y: page.getHeight() - maxY, width: maxX - minX, height: maxY - minY });
}
