import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { cropBetween, cropPixels } from "../src/core/document/crop";
import { createDocument, createQuestion, documentOptions, withDefaults } from "../src/core/document/document";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { visualString } from "../src/core/layout/bidi";
import { nextSectionLabel } from "../src/core/layout/blocks";
import { layoutDocument } from "../src/core/layout/layout";
import { DEFAULT_OPTIONS, uniformVariation, type LayoutOptions } from "../src/core/layout/options";
import type { GlyphItem, ImageAsset, ImageItem, Scene } from "../src/core/layout/scene";
import { loadDocument, saveDocument } from "../src/infra/documentStore";

const profile = createDemoProfile("demo", "2026-01-01T00:00:00.000Z");
const asset = (width: number, height: number): ImageAsset => ({ mime: "image/png", data: new Uint8Array([1]), width, height });
const write = (text: string, options: Partial<LayoutOptions>): Scene =>
  layoutDocument(text, profile, { variation: uniformVariation(0), ...options });
const glyphs = (scene: Scene, page = 0): GlyphItem[] => scene.pages[page]!.items.filter((i) => i.kind === "glyph");
const picture = (scene: Scene): ImageItem => scene.pages[0]!.items.find((i) => i.kind === "image")!;
const baselines = (scene: Scene): number[] => [...new Set(glyphs(scene).map((g) => +g.transform[5].toFixed(3)))];
const { margins, linePitch, page } = DEFAULT_OPTIONS;

describe("question picture", () => {
  it("sits inside the margins on page 1, above text that stays on the rules", () => {
    const scene = write("שלום\n".repeat(60), { question: { image: asset(400, 200), width: 0.5 } });
    const { box } = picture(scene);
    expect((box.maxX - box.minX) / (box.maxY - box.minY)).toBeCloseTo(2);
    expect(box.maxX - box.minX).toBeCloseTo((page.width - margins.left - margins.right) / 2);
    const first = baselines(scene)[0]!;
    expect(first).toBeGreaterThan(box.maxY + DEFAULT_OPTIONS.glyphSize);
    expect((first - margins.top) % linePitch).toBeCloseTo(0);
    expect(scene.pages.length).toBeGreaterThan(1);
    expect(scene.pages[1]!.items.some((i) => i.kind === "image")).toBe(false);
  });

  it("moves the text to page 2 when a tall picture fills page 1", () => {
    const scene = write("שלום", { question: { image: asset(100, 1000), width: 1 } });
    expect(picture(scene).box.maxY).toBeLessThanOrEqual(page.height - margins.bottom + 0.001);
    expect(glyphs(scene)).toHaveLength(0);
    expect(glyphs(scene, 1)).toHaveLength(4);
  });
});

describe("page settings", () => {
  it("covers the page with a custom background", () => {
    const scene = write("א", { background: "image", backgroundImage: asset(100, 100) });
    const { background } = scene.pages[0]!;
    if (background.kind !== "image") throw new Error("wrong background");
    expect(background.box.minY).toBeCloseTo(0);
    expect(background.box.minX).toBeLessThan(0);
    expect(Object.keys(scene.images)).toEqual([background.image]);
    expect(write("א", { background: "image" }).pages[0]!.background).toEqual({ kind: "blank" });
  });

  it("spaces paragraphs, by whole lines on ruled paper", () => {
    const gap = (options: Partial<LayoutOptions>): number => {
      const [a, b] = baselines(write("אב\nגד", options));
      return (b! - a!) / linePitch;
    };
    expect(gap({})).toBeCloseTo(1);
    expect(gap({ background: "blank", paragraphSpacing: 0.5 })).toBeCloseTo(1.5);
    expect(gap({ background: "ruled", paragraphSpacing: 1.2 })).toBeCloseTo(2);
  });
});

describe("text", () => {
  it("keeps an English line in its own order", () => {
    expect(visualString("Let X be normal.")).toBe("Let X be normal.");
  });

  it("continues section labels", () => {
    expect(nextSectionLabel("", "hebrew")).toBe("א.");
    expect(nextSectionLabel("א. x\nב. y\n1. z", "hebrew")).toBe("ג.");
    expect(nextSectionLabel("א. x\n1. z", "number")).toBe("2.");
    expect(nextSectionLabel("יד. x", "hebrew")).toBe("טו.");
    expect(nextSectionLabel("יט. x", "hebrew")).toBeNull();
  });
});

describe("crop", () => {
  it("accepts corners in any order, inside the picture only", () => {
    const crop = cropBetween([0.75, 1.4], [0.25, 0.5])!;
    expect(crop).toEqual({ x: 0.25, y: 0.5, width: 0.5, height: 0.5 });
    expect(cropPixels(crop, { width: 200, height: 101 })).toEqual({ x: 50, y: 51, width: 100, height: 50 });
    expect(cropBetween([0.5, 0.5], [0.505, 0.9])).toBeNull();
  });
});

describe("document", () => {
  it("is stored with its pictures and gets new fields on load", async () => {
    expect(await loadDocument()).toBeNull();
    const document = { ...createDocument("שלום"), question: createQuestion(asset(3, 2)) };
    await saveDocument(document);
    expect(await loadDocument()).toEqual(document);
    expect(withDefaults({ text: "א" }).page.linePitch).toBe(linePitch);
  });

  it("only passes the cropped picture on to the layout", () => {
    const question = { ...createQuestion(asset(3, 2)), image: asset(1, 1), width: 0.4 };
    const options = documentOptions({ ...createDocument(""), question, amount: 2 });
    expect(options.question).toEqual({ image: question.image, width: 0.4 });
    expect(options.variation!.size).toBe(2);
  });
});
