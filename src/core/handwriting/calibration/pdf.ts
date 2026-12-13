import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { drawFlatStrokes } from "../../pdf/flat";
import { A4, type Box, type Point, type Rgb } from "../../types";
import type { CharGroupId } from "../charset";
import { demoSkeleton } from "../demo/demoProfile";
import {
  CODE_BOXES,
  MARK_CENTERS,
  MARK_SIZE,
  encodePageCode,
  pagesForGroups,
  type SheetLabel,
  type SheetPage,
} from "./layout";

export interface CalibrationOptions {
  groups: readonly CharGroupId[];
  /** Baseline and x-height lines inside the cells. */
  guides: boolean;
  /** A parameter, so the output is reproducible. */
  date: Date;
}

const BLACK = rgb(0, 0, 0);
const GREY = rgb(0.45, 0.45, 0.45);
// Pale enough for extraction to ignore (see INK_THRESHOLD in extract/raster.ts).
const BORDER = rgb(0.83, 0.86, 0.92);
const GUIDE = rgb(0.8, 0.88, 0.97);
const LABEL_INK: Rgb = [0.25, 0.25, 0.3];
const HEBREW_LABEL_SCALE = 11;

const HEBREW_NAMES: Readonly<Record<string, string>> = {
  א: "alef", ב: "bet", ג: "gimel", ד: "dalet", ה: "he", ו: "vav", ז: "zayin", ח: "het",
  ט: "tet", י: "yod", כ: "kaf", ך: "kaf sofit", ל: "lamed", מ: "mem", ם: "mem sofit",
  נ: "nun", ן: "nun sofit", ס: "samekh", ע: "ayin", פ: "pe", ף: "pe sofit", צ: "tsadi",
  ץ: "tsadi sofit", ק: "qof", ר: "resh", ש: "shin", ת: "tav",
};

/** A4 sheets with five boxes per character, to be filled in by hand. */
export async function createCalibrationPdf({ groups, guides, date }: CalibrationOptions): Promise<Uint8Array> {
  const pages = pagesForGroups(groups);
  if (pages.length === 0) throw new Error("createCalibrationPdf: no groups selected");
  const doc = await PDFDocument.create();
  doc.setTitle("MyHand calibration sheet");
  doc.setCreationDate(date);
  doc.setModificationDate(date);
  const text = await doc.embedFont(StandardFonts.Helvetica);
  const symbols = await doc.embedFont(StandardFonts.Symbol);
  for (const sheet of pages) {
    const page = doc.addPage([A4.width, A4.height]);
    drawMarks(page, sheet.index);
    drawHeader(page, sheet, text);
    for (const cell of sheet.cells) {
      drawBox(page, cell.box);
      if (guides) {
        const { baselineY, xHeight } = cell.guides;
        drawLine(page, cell.box, baselineY, 0.6);
        drawLine(page, cell.box, baselineY - xHeight, 0.3);
      }
    }
    for (const label of sheet.labels) drawLabel(page, label, text, symbols);
  }
  return doc.save();
}

/** Only this module and `core/pdf` deal with PDF's bottom-left origin. */
const flip = (y: number): number => A4.height - y;

function drawMarks(page: PDFPage, pageIndex: number): void {
  for (const [x, y] of MARK_CENTERS) {
    page.drawRectangle({
      x: x - MARK_SIZE / 2,
      y: flip(y + MARK_SIZE / 2),
      width: MARK_SIZE,
      height: MARK_SIZE,
      color: BLACK,
    });
  }
  encodePageCode(pageIndex).forEach((bit, i) => {
    const box = CODE_BOXES[i]!;
    if (bit === 1) {
      page.drawRectangle({ x: box.minX, y: flip(box.maxY), width: box.maxX - box.minX, height: box.maxY - box.minY, color: BLACK });
    }
  });
}

function drawHeader(page: PDFPage, { group, part, parts }: SheetPage, font: PDFFont): void {
  const suffix = parts > 1 ? ` (${part}/${parts})` : "";
  page.drawText(`MyHand - ${group.title}${suffix}`, { x: 200, y: flip(30), size: 12, font, color: BLACK });
  page.drawText("Write each character 5 times, one per box, in dark ink. Keep the corner squares visible.", {
    x: 60, y: flip(56), size: 8, font, color: GREY,
  });
}

function drawBox(page: PDFPage, { minX, minY, maxX, maxY }: Box): void {
  page.drawRectangle({
    x: minX, y: flip(maxY), width: maxX - minX, height: maxY - minY, borderColor: BORDER, borderWidth: 0.6,
  });
}

function drawLine(page: PDFPage, { minX, maxX }: Box, y: number, thickness: number): void {
  page.drawLine({ start: { x: minX, y: flip(y) }, end: { x: maxX, y: flip(y) }, thickness, color: GUIDE });
}

/** The built-in PDF fonts have no Hebrew, so those labels are drawn as pen strokes. */
function drawLabel(page: PDFPage, { char, box }: SheetLabel, text: PDFFont, symbols: PDFFont): void {
  const centerX = (box.minX + box.maxX) / 2;
  const name = HEBREW_NAMES[char];
  if (name !== undefined || char === "₪") {
    const skeleton = demoSkeleton(char);
    const xs = skeleton.flat().map(([x]) => x);
    const left = centerX - ((Math.min(...xs) + Math.max(...xs)) / 2) * HEBREW_LABEL_SCALE;
    const baseline = box.minY + 29;
    drawFlatStrokes(
      page,
      skeleton.map((stroke, i) => ({
        points: stroke.map(([x, y]): Point => [left + x * HEBREW_LABEL_SCALE, baseline + y * HEBREW_LABEL_SCALE, 0.5]),
        color: LABEL_INK,
        width: 1.2,
        wordId: 0,
        glyphId: i,
      })),
    );
    if (name !== undefined) drawCentered(page, name, centerX, box.maxY - 2, 5, text);
    return;
  }
  const font = canEncode(text, char) ? text : symbols;
  drawCentered(page, char, centerX, box.minY + 30, 16, font);
}

function drawCentered(page: PDFPage, text: string, x: number, y: number, size: number, font: PDFFont): void {
  page.drawText(text, { x: x - font.widthOfTextAtSize(text, size) / 2, y: flip(y), size, font, color: GREY });
}

function canEncode(font: PDFFont, char: string): boolean {
  return font.getCharacterSet().includes(char.codePointAt(0)!);
}
