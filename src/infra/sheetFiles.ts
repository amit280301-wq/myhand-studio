import { GlobalWorkerOptions, getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import type { RgbaImage } from "../core/handwriting/extract/bitmap";
import type { Stroke } from "../core/handwriting/types";
import { readPdfStrokes } from "./pdfStrokes";

GlobalWorkerOptions.workerSrc = workerUrl;

/** Longest image side in pixels: about 220 dpi for A4, enough for pen strokes. */
const TARGET_SIZE = 2526;

export interface SheetImage {
  name: string;
  image: RgbaImage;
  strokes: Stroke[];
}

/** Yields every page of a PDF, or the single picture of an image file. */
export async function* readSheetFile(file: File): AsyncGenerator<SheetImage> {
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) yield* readPdf(file);
  else yield { name: file.name, image: await readImage(file), strokes: [] };
}

async function* readPdf(file: File): AsyncGenerator<SheetImage> {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise;
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: TARGET_SIZE / Math.max(size.width, size.height) });
      const { canvas, context } = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
      await page.render({ canvas, viewport }).promise;
      yield {
        name: `${file.name} – ${number}`,
        image: context.getImageData(0, 0, canvas.width, canvas.height),
        strokes: await readPdfStrokes(page, viewport.transform as number[]),
      };
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
}

async function readImage(file: File): Promise<RgbaImage> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, TARGET_SIZE / Math.max(bitmap.width, bitmap.height));
  const { canvas, context } = createCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function createCanvas(width: number, height: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas is not available");
  return { canvas, context };
}
