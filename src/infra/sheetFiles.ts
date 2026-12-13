import { GlobalWorkerOptions, getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from "pdfjs-dist";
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
  if (isPdf(file)) yield* readPdf(file);
  else yield { name: file.name, image: await readImage(file), strokes: [] };
}

async function* readPdf(file: File): AsyncGenerator<SheetImage> {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise;
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const { canvas, context, viewport } = await renderPage(page);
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

/** The first page of a PDF, or an image file, as a picture on white. */
export async function readFirstPage(file: File): Promise<HTMLCanvasElement> {
  if (!isPdf(file)) return (await drawImageFile(file)).canvas;
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    return (await renderPage(await (await task.promise).getPage(1))).canvas;
  } finally {
    await task.destroy();
  }
}

/** Opens a PDF for drawing single pages. `close` frees its memory. */
export async function openPdf(file: File): Promise<{ doc: PDFDocumentProxy; close(): void }> {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const close = (): void => void task.destroy();
  try {
    return { doc: await task.promise, close };
  } catch (error) {
    close();
    throw error;
  }
}

const isPdf = (file: File): boolean => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

export async function renderPage(page: PDFPageProxy): Promise<Canvas & { viewport: PageViewport }> {
  const size = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: TARGET_SIZE / Math.max(size.width, size.height) });
  const target = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
  await page.render({ canvas: target.canvas, viewport }).promise;
  return { ...target, viewport };
}

async function readImage(file: File): Promise<RgbaImage> {
  const { canvas, context } = await drawImageFile(file);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

async function drawImageFile(file: File): Promise<Canvas> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, TARGET_SIZE / Math.max(bitmap.width, bitmap.height));
  const { canvas, context } = createCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { canvas, context };
}

interface Canvas {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
}

/** Starts white, so that transparent pictures do not turn black or let the page rules through. */
export function createCanvas(width: number, height: number): Canvas {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas is not available");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  return { canvas, context };
}
