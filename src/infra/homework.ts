import type { ImageAsset } from "../core/layout/scene";
import { encodeCanvas } from "./imageAssets";
import { openPdf, renderPage } from "./sheetFiles";

/** An open PDF with questions, of which pages are drawn when they are needed. */
export interface Homework {
  name: string;
  pageCount: number;
  /** `number` counts from 1. The same page always gives the same picture object. */
  page(number: number): Promise<ImageAsset>;
  close(): void;
}

export async function openHomework(file: File): Promise<Homework> {
  const { doc, close } = await openPdf(file);
  const pages = new Map<number, Promise<ImageAsset>>();
  const draw = async (number: number): Promise<ImageAsset> => {
    const page = await doc.getPage(number);
    const { canvas } = await renderPage(page);
    page.cleanup();
    return encodeCanvas(canvas, "image/png");
  };
  return {
    name: file.name,
    pageCount: doc.numPages,
    page(number) {
      const known = pages.get(number);
      if (known) return known;
      const drawn = draw(number);
      pages.set(number, drawn);
      // A page that failed can be tried again.
      drawn.catch(() => pages.delete(number));
      return drawn;
    },
    close,
  };
}
