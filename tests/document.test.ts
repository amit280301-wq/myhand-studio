import { describe, expect, it } from "vitest";
import { cropBetween, cropPixels } from "../src/core/document/crop";
import { createDocument, documentOptions, layoutStudioDocument, withDefaults } from "../src/core/document/document";
import { createQuestion, screenshot, type Question } from "../src/core/document/questions";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { visualString } from "../src/core/layout/bidi";
import { nextSectionLabel } from "../src/core/layout/blocks";
import { layoutDocument } from "../src/core/layout/layout";
import { DEFAULT_OPTIONS, uniformVariation, type LayoutOptions } from "../src/core/layout/options";
import type { GlyphItem, ImageAsset, ImageItem, Scene } from "../src/core/layout/scene";
const questionImage = (source: Parameters<typeof screenshot>[0]) => ({ ...screenshot(source), id: "i1" });

const profile = createDemoProfile("demo", "2026-01-01T00:00:00.000Z");
const asset = (width: number, height: number): ImageAsset => ({ mime: "image/png", data: new Uint8Array([1]), width, height });
const asked = (image: ImageAsset, answer: string, change: Partial<Question> = {}): Question => ({ ...createQuestion("q1", answer), images: [questionImage(image)], ...change });
const write = (text: string | Question[], options: Partial<LayoutOptions>): Scene =>
  layoutDocument(text, profile, { variation: uniformVariation(0), ...options });
const glyphs = (scene: Scene, page = 0): GlyphItem[] => scene.pages[page]!.items.filter((i) => i.kind === "glyph");
const picture = (scene: Scene): ImageItem => scene.pages[0]!.items.find((i) => i.kind === "image")!;
const baselines = (scene: Scene): number[] => [...new Set(glyphs(scene).map((g) => +g.transform[5].toFixed(3)))];
const { margins, linePitch, page } = DEFAULT_OPTIONS;

describe("question picture", () => {
  it("sits inside the margins on page 1, above text that stays on the rules", () => {
    const scene = write([asked(asset(400, 200), "שלום\n".repeat(60), { widthFrac: 0.5 })], {});
    const { box } = picture(scene);
    expect((box.maxX - box.minX) / (box.maxY - box.minY)).toBeCloseTo(2);
    expect(box.maxX - box.minX).toBeCloseTo(page.width / 2);
    expect((box.minX + box.maxX) / 2).toBeCloseTo((margins.left + page.width - margins.right) / 2);
    const first = baselines(scene)[0]!;
    expect(first).toBeGreaterThan(box.maxY + DEFAULT_OPTIONS.glyphSize);
    expect((first - margins.top) % linePitch).toBeCloseTo(0);
    expect(scene.pages.length).toBeGreaterThan(1);
    expect(scene.pages[1]!.items.some((i) => i.kind === "image")).toBe(false);
  });

  it("moves the text to page 2 when a tall picture fills page 1", () => {
    const scene = write([asked(asset(100, 1000), "שלום", { widthFrac: 1, keepWithAnswer: false })], {});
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
  const image = asset(3, 2);
  const old = { source: asset(9, 9), crop: { x: 0, y: 0, width: 1, height: 1 }, image, width: 0.5 };

  it("gets new fields on load", () => {
    const { keepWithAnswer: _, align: __, ...question } = createQuestion("q4", "א");
    const loaded = withDefaults({ questions: [question as Question] });
    expect(loaded.page).toMatchObject({ linePitch, labelMark: "none", pageNumbers: false });
    expect(loaded.edits).toEqual({});
    expect(loaded.questions).toEqual([createQuestion("q4", "א")]);
    expect(withDefaults({}).questions).toEqual([createQuestion("q1")]);
  });

  it("with one text and picture becomes a document with one question", () => {
    const loaded = withDefaults({ text: "א", question: old, edits: { question: { dy: 4 }, "b0/w0": { dx: 1 }, b0: { regen: 2 } } } as never);
    expect(loaded).not.toHaveProperty("text");
    expect(loaded).not.toHaveProperty("question");
    expect(loaded.questions).toHaveLength(1);
    expect(loaded.questions[0]).toMatchObject({
      id: "q1", answer: "א", images: [{ source: old.source, crop: old.crop, cropped: image }], keepWithAnswer: false, startOnNewPage: false,
    });
    expect(loaded.edits).toEqual({ "q1/i1": { dy: 4 }, "q1/b0/w0": { dx: 1 }, "q1/b0": { regen: 2 } });
    expect(withDefaults(loaded)).toEqual(loaded);
  });

  it("looks the same after that", () => {
    const text = "א. שלום $\\frac{a}{b}$ עולם\nועוד";
    const edits = { b0: { regen: 1 }, "b1/w0": { highlight: true } };
    const now = layoutStudioDocument(withDefaults({ text, question: null, edits } as never), profile);
    const before = layoutDocument(text, profile, { edits, seed: createDocument().seed });
    const bare = (scene: Scene): unknown[] => scene.pages.flatMap((p) => p.items).map(({ id, ...rest }) => ({ id: id.replace(/^q1\//, ""), ...rest }));
    expect(bare(now)).toEqual(bare(before));
    const { box } = picture(layoutStudioDocument(withDefaults({ text, question: old } as never), profile));
    expect(box.maxX - box.minX).toBeCloseTo((page.width - margins.left - margins.right) / 2);
    expect(box.minY).toBeCloseTo(margins.top - linePitch);
  });

  it("only passes the cropped picture on to the layout", () => {
    const question = asked(asset(3, 2), "", { images: [{ ...questionImage(asset(3, 2)), cropped: asset(1, 1) }] });
    const document = { ...createDocument(), questions: [question], amount: 2 };
    expect(layoutStudioDocument(document, profile).images).toEqual({ "q1/i1": question.images[0]!.cropped });
    expect(documentOptions(document).variation!.size).toBe(2);
  });
});
