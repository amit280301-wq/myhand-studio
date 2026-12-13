import { Path2D, createCanvas, loadImage } from "@napi-rs/canvas";
import { PDFDocument } from "pdf-lib";
import { OPS, getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, it } from "vitest";
import { itemBox } from "../src/core/geometry/sceneBox";
import { createScenePdf } from "../src/core/export/scenePdf";
import type { RgbaImage } from "../src/core/handwriting/extract/bitmap";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { layoutDocument } from "../src/core/layout/layout";
import type { ImageAsset, Scene } from "../src/core/layout/scene";
import { drawScenePage } from "../src/infra/scenePng";
import { renderPdf } from "./helpers/sheets";

const profile = createDemoProfile("demo", "2026-01-01T00:00:00.000Z");
const TEXT = "א. שלום עולם P(X=3)\nב. Central Limit Theorem\n$$\\sqrt{\\frac{\\lambda}{2}} = \\begin{pmatrix} 1 \\\\ 0 \\end{pmatrix}$$";

function redImage(): ImageAsset {
  const canvas = createCanvas(40, 20);
  const context = canvas.getContext("2d");
  context.fillStyle = "#f00";
  context.fillRect(0, 0, 40, 20);
  return { mime: "image/png", data: new Uint8Array(canvas.toBuffer("image/png")), width: 40, height: 20 };
}

/** A scene with a picture at a known place, to catch flipped axes. */
function withImage(scene: Scene): Scene {
  const box = { minX: 100, minY: 600, maxX: 200, maxY: 650 };
  const edit = { dx: 0, dy: 0, scale: 1 };
  const [first, ...rest] = scene.pages;
  return {
    ...scene,
    images: { red: redImage() },
    pages: [{ ...first!, items: [{ kind: "image", id: "i", image: "red", box, edit }, ...first!.items] }, ...rest],
  };
}

const pixel = ({ data, width }: RgbaImage, x: number, y: number): number[] =>
  [0, 1, 2].map((c) => data[(y * width + x) * 4 + c]!);

describe("PDF export", () => {
  it("writes A4 pages with vector outlines and no fonts", async () => {
    const scene = layoutDocument(`${TEXT}\n`.repeat(30), profile, { background: "grid" });
    const bytes = await createScenePdf(scene);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(scene.pages.length);
    expect(scene.pages.length).toBeGreaterThan(1);
    expect(doc.getPage(1).getSize()).toEqual({ width: 595.28, height: 841.89 });

    const task = getDocument({ data: bytes.slice(), verbosity: 0 });
    const page = await (await task.promise).getPage(1);
    const { fnArray } = await page.getOperatorList();
    const paths = fnArray.filter((fn) => fn === OPS.constructPath).length;
    // One path per glyph, plus one for the grid.
    expect(paths).toBe(scene.pages[0]!.items.filter((i) => i.kind === "glyph").length + 1);
    expect(fnArray).not.toContain(OPS.setFont);
    await task.destroy();
  });

  it("puts pictures at their place on the page", async () => {
    const image = await renderPdf(await createScenePdf(withImage(layoutDocument(TEXT, profile))), 1);
    expect(pixel(image, 150, 625)).toEqual([255, 0, 0]);
    expect(pixel(image, 150, 590)).not.toEqual([255, 0, 0]);
    expect(pixel(image, 150, 660)).not.toEqual([255, 0, 0]);
  });
});

describe("PNG export", () => {
  beforeAll(() => {
    Object.assign(globalThis, { Path2D });
  });

  /** The first page of both exports, at 2 pixels per point. */
  const renderBoth = async (scene: Scene): Promise<{ pdf: RgbaImage; png: RgbaImage }> => {
    const pdf = await renderPdf(await createScenePdf(scene), 2);
    const canvas = createCanvas(pdf.width, pdf.height);
    const context = canvas.getContext("2d");
    context.scale(2, 2);
    const red = await loadImage(Buffer.from(scene.images["red"]!.data));
    drawScenePage(
      context as unknown as CanvasRenderingContext2D,
      scene.pages[0]!,
      scene.ink,
      new Map([["red", red as unknown as CanvasImageSource]]),
    );
    const { data } = context.getImageData(0, 0, pdf.width, pdf.height);
    return { pdf, png: { width: pdf.width, height: pdf.height, data } };
  };

  it("looks like the PDF", async () => {
    const { pdf, png } = await renderBoth(withImage(layoutDocument(TEXT, profile)));
    let different = 0;
    let ink = 0;
    for (let i = 0; i < png.data.length; i += 4) {
      if (Math.abs(png.data[i]! - pdf.data[i]!) > 90) different++;
      if (pdf.data[i]! < 120) ink++;
    }
    expect(ink).toBeGreaterThan(1000);
    expect(different).toBeLessThan(ink * 0.03);
  });

  it("has the same marker, label marks and moved items as the PDF", async () => {
    const edits = { "b0/w0": { highlight: true, dx: -60, dy: 200, scale: 2 } };
    const scene = withImage(layoutDocument(TEXT, profile, { edits, labelMark: "circle", pageNumbers: true, background: "blank" }));
    const { pdf, png } = await renderBoth(scene);
    const yellow = ({ data }: RgbaImage): number[] => {
      const found: number[] = [];
      for (let i = 0; i < data.length; i += 4) if (data[i]! > 240 && data[i + 1]! > 240 && data[i + 2]! < 170) found.push(i);
      return found;
    };
    const inPdf = new Set(yellow(pdf));
    const inPng = yellow(png);
    expect(inPdf.size).toBeGreaterThan(2000);
    expect(inPng.filter((i) => !inPdf.has(i)).length).toBeLessThan(inPdf.size * 0.03);
    expect(Math.abs(inPng.length - inPdf.size)).toBeLessThan(inPdf.size * 0.03);
    // Ink lies on the marker.
    const marker = scene.pages[0]!.items.find((item) => item.kind === "highlight")!;
    const { minX, minY, maxX, maxY } = itemBox(marker);
    let dark = 0;
    for (let y = Math.ceil(minY * 2); y < maxY * 2; y++) {
      for (let x = Math.ceil(minX * 2); x < maxX * 2; x++) if (pixel(pdf, x, y)[0]! < 120) dark++;
    }
    expect(dark).toBeGreaterThan(200);
  });
});
