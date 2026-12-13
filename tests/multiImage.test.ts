import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument } from "pdf-lib";
import { OPS, getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { createDocument, layoutStudioDocument, withDefaults, type StudioDocument } from "../src/core/document/document";
import { appendImage, createQuestion, moveImage, removeImage, replaceImage, screenshot } from "../src/core/document/questions";
import { exportWorkspace, importWorkspace } from "../src/core/document/workspace";
import { createScenePdf } from "../src/core/export/scenePdf";
import { itemBox } from "../src/core/geometry/sceneBox";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { DEFAULT_OPTIONS } from "../src/core/layout/options";
import type { ImageAsset, ImageItem, Scene } from "../src/core/layout/scene";

const NOW = "2026-01-01T00:00:00.000Z";
const profile = createDemoProfile("demo", NOW);
const { linePitch } = DEFAULT_OPTIONS;
const coloured = (fill: string, width = 40, height = 20): ImageAsset => {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = fill;
  context.fillRect(0, 0, width, height);
  return { mime: "image/png", data: new Uint8Array(canvas.toBuffer("image/png")), width, height };
};
const pictures = (scene: Scene): (ImageItem & { page: number })[] =>
  scene.pages.flatMap(({ items }, page) => items.flatMap((item) => (item.kind === "image" ? [{ ...item, page }] : [])));
const answerTop = (scene: Scene, page: number): number =>
  Math.min(...scene.pages[page]!.items.filter((item) => item.kind === "glyph").map((item) => itemBox(item).minY));

const withShots = (...shots: ImageAsset[]): StudioDocument =>
  shots.reduce((document, shot) => appendImage(document, "q1", screenshot(shot)), createDocument("תשובה"));

describe("several screenshots in one question", () => {
  it("upgrades a question with a single picture, and its edits", () => {
    const red = coloured("#f00");
    const { images: _, ...plain } = createQuestion("q1", "א");
    const stored = {
      ...createDocument(),
      questions: [{ ...plain, image: { ...screenshot(red), sourcePage: 3 } }, { ...createQuestion("q2", "ב"), images: undefined, image: null }],
      edits: { "q1/image": { dy: 4 }, "q1/b0": { dx: 1 }, "q2/b0": { dx: 2 } },
    };
    const document = withDefaults(stored as never);
    expect(document.questions[0]!.images).toEqual([{ ...screenshot(red), sourcePage: 3, id: "i1" }]);
    expect(document.questions[1]!.images).toEqual([]);
    expect(document.edits).toEqual({ "q1/i1": { dy: 4 }, "q1/b0": { dx: 1 }, "q2/b0": { dx: 2 } });
  });

  it("reads backups of version 2, where questions had one picture", () => {
    const document = withShots(coloured("#f00"));
    const edited = { ...document, edits: { "q1/i1": { dx: 3 } } };
    const file = JSON.parse(exportWorkspace({ profiles: [profile], activeProfileId: "demo", pageStyles: [], documents: [{ id: "a", name: "x", createdAt: NOW, updatedAt: NOW, document: edited }], activeDocumentId: "a" } as never, NOW));
    expect(file.version).toBe(3);
    const stored = file.workspace.documents[0].document;
    const { images, ...rest } = stored.questions[0];
    const { id: _, ...image } = images[0];
    stored.questions[0] = { ...rest, image };
    stored.edits = { "q1/image": { dx: 3 } };
    file.version = 2;
    const result = importWorkspace(JSON.stringify(file));
    if (!result.ok) throw new Error(result.error);
    const restored = result.workspace.documents[0]!.document;
    expect(restored.questions[0]!.images.map(({ id }) => id)).toEqual(["i1"]);
    expect(restored.edits).toEqual({ "q1/i1": { dx: 3 } });
  });

  it("appends, reorders, replaces and deletes screenshots with stable ids", () => {
    const [a, b, c] = [coloured("#f00"), coloured("#0f0"), coloured("#00f")];
    let document = withShots(a, b, c);
    const ids = (d: StudioDocument): string[] => d.questions[0]!.images.map(({ id }) => id);
    expect(ids(document)).toEqual(["i1", "i2", "i3"]);
    document = { ...document, edits: { "q1/i2": { dx: 5 }, "q1/i3": { dy: 2 } } };

    const moved = moveImage(document, "q1", "i3", -2);
    expect(ids(moved)).toEqual(["i3", "i1", "i2"]);
    expect(moved.edits).toEqual(document.edits);
    expect(moveImage(document, "q1", "i1", -1)).toBe(document);

    const removed = removeImage(document, "q1", "i2");
    expect(ids(removed)).toEqual(["i1", "i3"]);
    expect(removed.edits).toEqual({ "q1/i3": { dy: 2 } });
    expect(ids(appendImage(removed, "q1", screenshot(b)))).toEqual(["i1", "i3", "i4"]);

    const recropped = replaceImage(document, "q1", "i2", { ...screenshot(b), crop: { x: 0, y: 0, width: 0.5, height: 1 } });
    expect(recropped.questions[0]!.images[1]).toMatchObject({ id: "i2", crop: { width: 0.5 } });
    expect(recropped.edits).toEqual(document.edits);
    const other = replaceImage(document, "q1", "i2", screenshot(coloured("#ff0")));
    expect(other.edits).toEqual({ "q1/i3": { dy: 2 } });
  });

  it("lays out two screenshots one under the other, then the answer", () => {
    const scene = layoutStudioDocument(withShots(coloured("#f00", 400, 100), coloured("#00f", 400, 100)), profile);
    const [first, second] = pictures(scene);
    expect([first!.id, second!.id]).toEqual(["q1/i1", "q1/i2"]);
    expect(Object.keys(scene.images)).toEqual(["q1/i1", "q1/i2"]);
    expect(second!.page).toBe(0);
    const gap = second!.box.minY - first!.box.maxY;
    expect(gap).toBeGreaterThan(0.2 * linePitch);
    expect(gap).toBeLessThan(0.5 * linePitch);
    expect(answerTop(scene, 0)).toBeGreaterThan(second!.box.maxY);
  });

  it("moves a screenshot that does not fit to the next page, and draws both in the PDF", async () => {
    const document = { ...withShots(coloured("#f00", 400, 500), coloured("#00f", 400, 500)), page: { ...createDocument().page, background: "grid" as const } };
    const scene = layoutStudioDocument(document, profile);
    const [first, second] = pictures(scene);
    expect([first!.page, second!.page]).toEqual([0, 1]);
    expect(answerTop(scene, 1)).toBeGreaterThan(second!.box.maxY);
    expect(scene.pages[0]!.items.some((item) => item.kind === "glyph")).toBe(false);

    const bytes = await createScenePdf(scene);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2);
    const task = getDocument({ data: bytes.slice(), verbosity: 0 });
    const pdf = await task.promise;
    for (const page of [1, 2]) {
      const { fnArray } = await (await pdf.getPage(page)).getOperatorList();
      expect(fnArray.filter((fn) => fn === OPS.paintImageXObject)).toHaveLength(1);
    }
    await task.destroy();
  });
});
