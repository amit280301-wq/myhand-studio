// Renders each generated PDF with pdf.js, a reader independent of pdf-lib.
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const SCALE = 1.5;
const outDir = new URL("./out/", import.meta.url);
const standardFontDataUrl = fileURLToPath(new URL("../../node_modules/pdfjs-dist/standard_fonts/", import.meta.url)).replaceAll("\\", "/");
for (const file of (await readdir(outDir)).filter((f) => f.endsWith(".pdf"))) {
  const data = new Uint8Array(await readFile(new URL(file, outDir)));
  const task = getDocument({ data, standardFontDataUrl });
  const page = await (await task.promise).getPage(1);
  const viewport = page.getViewport({ scale: SCALE });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
  await writeFile(new URL(file.replace(/\.pdf$/, ".png"), outDir), canvas.toBuffer("image/png"));
  const annotations = await page.getAnnotations();
  console.log(`${file}: ${annotations.length} annotations`);
  await task.destroy();
}
