import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";
import { drawRuledBackground } from "../src/core/pdf/background";
import { drawFlatStrokes } from "../src/core/pdf/flat";
import { addInkAnnotations, type InkOptions } from "../src/core/pdf/ink";
import type { Rgb, ScenePage } from "../src/core/types";
import { shalomPage } from "./shalom";

const RED: Rgb = [0.85, 0, 0];
const BLUE: Rgb = [0, 0.2, 0.9];

type Draw = (page: PDFPage, scene: ScenePage) => void;

const ink =
  (options: Partial<InkOptions> = {}): Draw =>
  (page, scene) =>
    addInkAnnotations(page, scene.strokes, {
      granularity: "stroke",
      appearance: "line",
      date: new Date(),
      idPrefix: "myhand-p0",
      ...options,
    });

/** Every file differs from A in exactly one respect, so each result has one cause. */
export const SPIKE_FILES: Record<string, { draw: Draw; color?: Rgb }> = {
  A_ink_with_AP: { draw: ink() },
  B_ink_no_AP: { draw: ink({ appearance: "none" }) },
  C_ink_per_word: { draw: ink({ granularity: "word" }) },
  D_ink_per_glyph: { draw: ink({ granularity: "glyph" }) },
  E_flat_vector: { draw: (page, scene) => drawFlatStrokes(page, scene.strokes) },
  F_background_plus_ink: {
    draw: (page, scene) => {
      drawRuledBackground(page, { spacing: 20, top: 104 });
      ink()(page, scene);
    },
  },
  G_ink_outline_AP: { draw: ink({ appearance: "outline" }) },
  H_ink_diagnostic: { draw: ink({ appearanceColor: BLUE }), color: RED },
};

export async function buildSpikeFile(name: string): Promise<Uint8Array> {
  const spec = SPIKE_FILES[name];
  if (!spec) throw new Error(`Unknown spike file: ${name}`);
  const scene = shalomPage(spec.color);
  const doc = await PDFDocument.create();
  doc.setTitle(name);
  const page = doc.addPage([scene.width, scene.height]);
  // A printed label, so the open file can be identified on the iPad.
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText(name, { x: 40, y: scene.height - 50, size: 12, font, color: rgb(0.5, 0.5, 0.5) });
  spec.draw(page, scene);
  return doc.save();
}
