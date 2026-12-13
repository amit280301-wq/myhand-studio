import { describe, expect, it } from "vitest";
import { createDocument, createQuestion, documentOptions, withQuestion, type StudioDocument } from "../src/core/document/document";
import { rebaseEdits, withText } from "../src/core/document/rebase";
import { itemBox } from "../src/core/geometry/sceneBox";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { boxCenter, moveItem, patchEdit, regenerate, resetEdits, type Edits } from "../src/core/layout/edits";
import { QUESTION_ID, defaultTarget, isWithin, itemKind, selectableLevels } from "../src/core/layout/itemId";
import { layoutDocument } from "../src/core/layout/layout";
import { HIGHLIGHT_COLOR, toggleHighlight } from "../src/core/layout/marks";
import { DEFAULT_OPTIONS, type LayoutOptions } from "../src/core/layout/options";
import { placeQuestion, settleQuestion } from "../src/core/layout/question";
import { DRAWN, paintOrder, type GlyphItem, type HighlightItem, type ImageAsset, type Scene, type SceneItem } from "../src/core/layout/scene";
import { canSwapVariant, hitTest, selectionBox, selectionText, swapVariants } from "../src/core/layout/selection";

const profile = createDemoProfile("demo", "2026-01-01T00:00:00.000Z");
const TEXT = "שלום עולם טוב\nא. נסמן $\\frac{a}{b}$ ונקבל תשובה\n$$\\sum_{i=0}^{K} \\pi_i = 1$$\nסוף הפתרון";
const write = (edits: Edits, options: Partial<LayoutOptions> = {}, text = TEXT): Scene => layoutDocument(text, profile, { edits, ...options });
const all = (scene: Scene): SceneItem[] => scene.pages.flatMap((p) => p.items);
const inside = (scene: Scene, id: string): SceneItem[] => all(scene).filter((item) => isWithin(item.id, id));
const outside = (scene: Scene, id: string): SceneItem[] => all(scene).filter((item) => !isWithin(item.id, id));
const highlights = (scene: Scene): HighlightItem[] => all(scene).filter((item) => item.kind === "highlight");
const marks = (scene: Scene): GlyphItem[] => all(scene).filter((item) => item.kind === "glyph").filter(({ id }) => id.endsWith("/mark"));
const box = (scene: Scene, id: string) => selectionBox(scene.pages[0]!, id)!;
const picture: ImageAsset = { mime: "image/png", data: new Uint8Array([1]), width: 400, height: 200 };
const plain = write({});

describe("item ids", () => {
  it("are unique and name the place in the text", () => {
    const ids = all(plain).map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(selectionText(plain, "b0/w1")).toBe("עולם");
    expect(selectionText(plain, "b0")).toBe("שלום עולם טוב");
    expect(selectionText(plain, "b1/L0")).toBe("א.");
    expect(ids.every((id) => itemKind(id) === "glyph")).toBe(true);
  });

  it("offer levels to select", () => {
    expect(selectableLevels("b1/w1/m0/p2")).toEqual(["b1", "b1/w1", "b1/w1/m0", "b1/w1/m0/p2"]);
    expect(selectableLevels("b2/m0/p2")).toEqual(["b2/m0", "b2/m0/p2"]);
    expect(defaultTarget("b1/w1/m0/p2")).toBe("b1/w1/m0");
    expect(defaultTarget("b0/w2/c1")).toBe("b0/w2");
    expect(defaultTarget(QUESTION_ID)).toBe(QUESTION_ID);
  });

  it("are found by clicking", () => {
    const [x, y] = boxCenter(itemBox(inside(plain, "b0/w1/c2")[0]!));
    expect(hitTest(plain.pages[0]!, x, y)).toBe("b0/w1/c2");
    expect(hitTest(plain.pages[0]!, 5, 830)).toBeNull();
  });
});

describe("moving and resizing", () => {
  it.each(["b0/w1/c0", "b0/w1", "b1/w1/m0", "b2/m0", "b3"])("applies to %s only", (id) => {
    const edited = write({ [id]: { dx: 12, dy: -7, scale: 1.5 } });
    const [before, after] = [box(plain, id), box(edited, id)];
    expect(boxCenter(after)[0]).toBeCloseTo(boxCenter(before)[0] + 12);
    expect(boxCenter(after)[1]).toBeCloseTo(boxCenter(before)[1] - 7);
    expect(after.maxX - after.minX).toBeCloseTo(1.5 * (before.maxX - before.minX));
    expect(outside(edited, id)).toEqual(outside(plain, id));
  });

  it("survives a new layout with other settings", () => {
    const edits = { "b0/w1": { dx: 30 } };
    for (const options of [{ glyphSize: 12 }, { seed: 99 }, { linePitch: 30 }]) {
      const shift = boxCenter(box(write(edits, options), "b0/w1"))[0] - boxCenter(box(write({}, options), "b0/w1"))[0];
      expect(shift).toBeCloseTo(30);
    }
  });

  it("adds up, also inside a resized paragraph", () => {
    let edits: Edits = { b0: { scale: 2 } };
    const before = boxCenter(box(write(edits), "b0/w0"));
    edits = moveItem(moveItem(edits, "b0/w0", { dx: 10 }), "b0/w0", { dx: 4, dy: 6 });
    expect(edits["b0/w0"]).toEqual({ dx: 7, dy: 3 });
    const after = boxCenter(box(write(edits), "b0/w0"));
    expect([after[0] - before[0], after[1] - before[1]].map((v) => +v.toFixed(3))).toEqual([14, 6]);
  });

  it("is undone by a reset of the item or of what contains it", () => {
    const edits: Edits = { "b0/w1": { dx: 5 }, "b0/w1/c0": { scale: 2 }, "b0/w10": { dx: 1 }, b1: { highlight: true } };
    expect(resetEdits(edits, "b0/w1")).toEqual({ "b0/w10": { dx: 1 }, b1: { highlight: true } });
    expect(patchEdit({ b0: { dx: 3 } }, "b0", { dx: 0, scale: 1 })).toEqual({});
  });
});

describe("variants and local seeds", () => {
  it.each(["b0/w1", "b1", "b1/w1/m0", "b1/L0", "b2/m0"])("writes %s anew and leaves the rest alone", (id) => {
    const once = write(regenerate({}, id));
    expect(outside(once, id)).toEqual(outside(plain, id));
    expect(inside(once, id)).not.toEqual(inside(plain, id));
    expect(inside(once, id).map((item) => item.id)).toEqual(inside(plain, id).map((item) => item.id));
    expect(inside(write(regenerate(regenerate({}, id), id)), id)).not.toEqual(inside(once, id));
    expect(write(regenerate({}, id))).toEqual(once);
  });

  it("can rewrite a formula after its paragraph", () => {
    const edits = regenerate({}, "b1");
    const id = "b1/w1/m0";
    expect(inside(write(regenerate(edits, id)), id)).not.toEqual(inside(write(edits), id));
    expect(outside(write(regenerate(edits, id)), id)).toEqual(outside(write(edits), id));
  });

  it("does not change the line breaks or pages of a long text", () => {
    const text = "ההסתברות של המאורע היא P(X=3) לפי הנוסחה ".repeat(80);
    const [before, after] = [write({}, {}, text), write(regenerate({}, "b0"), {}, text)];
    const places = (scene: Scene) => scene.pages.map((p) => p.items.map((i) => [i.id, "line" in i && i.line]));
    expect(places(after)).toEqual(places(before));
  });

  it("swaps the variant of one character or a whole word, through all of them", () => {
    const variantOf = (scene: Scene, id: string) => inside(scene, id).map((i) => i.kind === "glyph" && i.variantId);
    const id = "b0/w1/c0";
    const count = profile.glyphs["ע"]!.length;
    let edits: Edits = {};
    const seen = new Set(variantOf(plain, id));
    for (let i = 1; i < count; i++) {
      edits = swapVariants(edits, write(edits), profile, id);
      variantOf(write(edits), id).forEach((variant) => seen.add(variant));
    }
    expect(seen.size).toBe(count);
    expect(outside(write(edits), id)).toEqual(outside(plain, id));
    const word = write(swapVariants({}, plain, profile, "b0/w1"));
    variantOf(word, "b0/w1").forEach((variant, i) => expect(variant).not.toBe(variantOf(plain, "b0/w1")[i]));
    expect(canSwapVariant(plain, profile, QUESTION_ID)).toBe(false);
    // Rewriting lets go of the chosen variants.
    expect(regenerate({ [id]: { variant: "x" } }, "b0/w1")).toEqual({ "b0/w1": { regen: 1 } });
  });
});

describe("academic marks", () => {
  it("puts one marker stroke behind each line of a highlighted item", () => {
    const text = `${"מילים רבות בפסקה ארוכה ".repeat(12)}\nסוף`;
    const scene = write({ b0: { highlight: true } }, {}, text);
    const lines = new Set(all(scene).flatMap((i) => (i.kind === "glyph" && isWithin(i.id, "b0") ? [i.line] : [])));
    expect(lines.size).toBeGreaterThan(2);
    expect(highlights(scene)).toHaveLength(lines.size);
    expect(highlights(scene)[0]).toMatchObject({ color: HIGHLIGHT_COLOR });
    expect(highlights(scene)[0]!.opacity).toBeLessThan(0.6);
    expect(all(scene).filter((i) => i.kind !== "highlight")).toEqual(all(write({}, {}, text)));
    const kinds = paintOrder(scene.pages[0]!.items).map((i) => i.kind);
    expect(kinds.lastIndexOf("highlight")).toBeLessThan(kinds.indexOf("glyph"));
  });

  it("covers the item, wherever it was moved", () => {
    for (const id of ["b0/w1", "b2/m0"]) {
      const scene = write({ [id]: { highlight: true, dx: -20, dy: 15, scale: 1.3 } });
      const marker = itemBox(highlights(scene)[0]!);
      const ink = box(scene, id);
      expect(marker.minX).toBeLessThan(ink.minX + 3);
      expect(marker.maxX).toBeGreaterThan(ink.maxX - 3);
      expect(marker.minY).toBeLessThan(ink.minY + 3);
      expect(marker.maxY).toBeGreaterThan(ink.maxY - 3);
    }
  });

  it("never lays two markers on top of each other", () => {
    const edits = toggleHighlight(toggleHighlight({}, "b0/w1"), "b0");
    expect(edits).toEqual({ b0: { highlight: true } });
    expect(toggleHighlight(edits, "b0/w1")).toEqual({});
    expect(highlights(write({ b0: { highlight: true }, "b0/w1": { highlight: true } }))).toHaveLength(1);
  });

  it("draws circles and underlines at section labels only", () => {
    const text = "פתיחה\nא. ראשון\nב. שני";
    expect(marks(write({}, {}, text))).toEqual([]);
    const circles = write({}, { labelMark: "circle" }, text);
    expect(marks(circles).map(({ id, char, variantId }) => [id, char, variantId])).toEqual([
      ["b1/L0/mark", "circle", DRAWN],
      ["b2/L0/mark", "circle", DRAWN],
    ]);
    const [circle, label] = [itemBox(marks(circles)[0]!), box(circles, "b1/L0")];
    expect(circle.minX).toBeLessThan(label.minX);
    expect(circle.maxX).toBeGreaterThan(label.maxX);
    expect(circle.minY).toBeLessThan(label.minY);
    expect(circle.maxY).toBeGreaterThan(label.maxY);
    // The text beside it stays outside the circle.
    expect(box(circles, "b1/w0").maxX).toBeLessThan(circle.minX);

    const own = write({ "b1/L0": { mark: "underline" }, "b2/L0": { mark: "none" } }, { labelMark: "circle" }, text);
    expect(marks(own).map(({ char }) => char)).toEqual(["underline"]);
    expect(itemBox(marks(own)[0]!).minY).toBeGreaterThan(box(own, "b1/L0").maxY - 3);
  });
});

describe("question picture", () => {
  const options = (edits: Edits, keepWithAnswer: boolean, image = picture): LayoutOptions => ({
    ...DEFAULT_OPTIONS,
    question: { image, width: 0.5, keepWithAnswer },
    edits,
  });
  const firstLine = (o: LayoutOptions): number => box(layoutDocument("שלום", profile, o), "b0").minY;

  it("takes the answer along when they are kept together", () => {
    const moved = { [QUESTION_ID]: { dy: 100 } };
    expect(firstLine(options(moved, true)) - firstLine(options({}, true))).toBeCloseTo(100);
    expect(firstLine(options(moved, false))).toBeCloseTo(firstLine(options({}, false)));
    expect(placeQuestion(options(moved, false))!.box.minY).toBeCloseTo(placeQuestion(options({}, false))!.box.minY + 100);
  });

  it("leaves room for the answer under a tall picture", () => {
    const tall = { ...picture, width: 100, height: 1000 };
    const scene = (keep: boolean) => layoutDocument("שלום", profile, options({}, keep, tall));
    expect(scene(false).pages).toHaveLength(2);
    expect(scene(true).pages).toHaveLength(1);
  });

  it("is resized, stays on the page, and can be moved back at once", () => {
    const widthOf = (edits: Edits): number => {
      const { minX, maxX } = placeQuestion(options(edits, false))!.box;
      return maxX - minX;
    };
    expect(widthOf({ [QUESTION_ID]: { scale: 1.5 } })).toBeCloseTo(1.5 * widthOf({}));
    const far = options({ [QUESTION_ID]: { dx: 5000 } }, false);
    expect(placeQuestion(far)!.box.maxX).toBeCloseTo(far.page.width);
    const back = options(moveItem(settleQuestion(far), QUESTION_ID, { dx: -10 }), false);
    expect(placeQuestion(back)!.box.maxX).toBeCloseTo(far.page.width - 10, 2);
  });

  it("starts afresh with another picture", () => {
    const document: StudioDocument = { ...createDocument("א"), question: createQuestion(picture), edits: { [QUESTION_ID]: { dx: 9 }, b0: { dx: 1 } } };
    expect(withQuestion(document, { ...document.question!, width: 0.5 }).edits).toEqual(document.edits);
    expect(withQuestion(document, createQuestion({ ...picture })).edits).toEqual({ b0: { dx: 1 } });
    expect(documentOptions(document).edits).toBe(document.edits);
  });
});

describe("edits while the text changes", () => {
  const edit = { dx: 5 };
  it.each([
    ["a paragraph added before", "אחת שתיים\nשלוש", "חדש\nאחת שתיים\nשלוש", "b1/w0", "b2/w0"],
    ["words typed before", "אחת שתיים שלוש", "אחת ועוד משהו שתיים שלוש", "b0/w2", "b0/w4"],
    ["letters typed in the word itself", "אחת שתיים", "אחת שתייםם", "b0/w1", "b0/w1"],
    ["a letter typed before the character", "שלום", "השלום", "b0/w0/c3", "b0/w0/c4"],
    ["a paragraph split in two", "אחת שתיים שלוש", "אחת\nשתיים שלוש", "b0/w2", "b1/w1"],
    ["paragraphs joined", "אחת\nשתיים שלוש", "אחת שתיים שלוש", "b1/w1", "b0/w2"],
    ["a section label added", "אחת שתיים", "א. אחת שתיים", "b0/w1", "b0/w1"],
    ["a part of an unchanged formula", "לכן $a+b$", "ולכן גם $a+b$", "b0/w1/m0/p2", "b0/w2/m0/p2"],
    ["an unchanged formula on its own lines", "א\n$$x$$", "א\nב\n$$x$$", "b1/m0/p0", "b2/m0/p0"],
    ["a page break", "אחת\nשתיים", "אחת\n\\newpage\nשתיים", "b1", "b1"],
  ])("follow %s", (_, before, after, id, expected) => {
    expect(rebaseEdits({ [id]: edit }, before, after)).toEqual({ [expected]: edit });
  });

  it("go away with their item, but the question stays", () => {
    const document = { ...createDocument("אחת\nשתיים"), edits: { b1: edit, "b0/w0": edit, [QUESTION_ID]: edit } };
    expect(withText(document, "אחת").edits).toEqual({ "b0/w0": edit, [QUESTION_ID]: edit });
    expect(withText(document, "משהו אחר לגמרי\nועוד\nועוד אחד").edits).toEqual({ [QUESTION_ID]: edit });
  });
});
