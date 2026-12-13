import { describe, expect, it } from "vitest";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { isolateFormulas, visualString } from "../src/core/layout/bidi";
import { parseBlocks } from "../src/core/layout/blocks";
import { layoutDocument } from "../src/core/layout/layout";
import { DEFAULT_OPTIONS, uniformVariation } from "../src/core/layout/options";
import { glyphOutlines, type GlyphItem, type ImageItem, type Scene, type SceneItem } from "../src/core/layout/scene";
import { wrapWords } from "../src/core/layout/wrap";

const profile = createDemoProfile("demo", "2026-01-01T00:00:00.000Z");
const { margins, page: A4_PAGE } = DEFAULT_OPTIONS;
const RIGHT = A4_PAGE.width - margins.right;
const items = (scene: Scene): Exclude<SceneItem, ImageItem>[] =>
  scene.pages.flatMap((p) => p.items).filter((item) => item.kind !== "image");
const glyphs = (scene: Scene): GlyphItem[] => items(scene).filter((item) => item.kind === "glyph");
/** Characters by position, left to right. */
const drawn = (list: readonly GlyphItem[]): string =>
  [...list].sort((a, b) => a.transform[4] - b.transform[4]).map((g) => g.char).join("");
const LONG = "ההסתברות של המאורע היא P(X=3) לפי הנוסחה ".repeat(12);

describe("bidi", () => {
  it.each([
    ["שלום עולם", "םלוע םולש"],
    ["נחשב P(X=3) כעת", "תעכ P(X=3) בשחנ"],
    ["לפי Central Limit Theorem נקבל", "לבקנ Central Limit Theorem יפל"],
    ["יש 125 איש", "שיא 125 שי"],
    ["לכן 3 + 4 = 7.", ".3 + 4 = 7 ןכל"],
    ["(ראו n = 10)", "(n = 10 ואר)"],
    ["ב-5 ימים", "םימי 5-ב"],
    ["תוחלת E(X) = 10 · 0.3 = 3, ושונות", "תונושו ,E(X) = 10 · 0.3 = 3 תלחות"],
  ])("%s", (logical, visual) => expect(visualString(logical)).toBe(visual));

  it("keeps brackets around a whole formula in the Hebrew sentence", () => {
    expect(isolateFormulas("עם (n=10, p=0.3), לכן")).toBe("עם (\u2066n=10, p=0.3\u2069), לכן");
    expect(isolateFormulas("אז (a+b)(a-b) = 0")).toBe("אז \u2066(a+b)(a-b) = 0\u2069");
    expect(visualString("עם (n=10, p=0.3), לכן")).toBe("ןכל ,(n=10, p=0.3) םע");
  });

  it("places glyphs in visual order, with brackets mirrored in Hebrew", () => {
    expect(drawn(glyphs(layoutDocument("אב (גד) P(X=3)", profile)))).toBe("P(X=3)(דג)בא");
  });
});

describe("blocks", () => {
  it("recognises sections, paragraphs and gaps", () => {
    expect(parseBlocks("\nפתיח\n\n\nא. ראשון\n12) second\nלא. אבל\n0.5 הוא\n")).toEqual([
      { kind: "paragraph", text: "פתיח" },
      { kind: "gap" },
      { kind: "section", label: "א.", text: "ראשון" },
      { kind: "section", label: "12)", text: "second" },
      { kind: "paragraph", text: "לא. אבל" },
      { kind: "paragraph", text: "0.5 הוא" },
    ]);
  });

  it("hangs wrapped section text beside its label", () => {
    const list = glyphs(layoutDocument(`א. ${LONG}`, profile));
    const label = list.filter((g) => g.word === 0);
    expect(drawn(label)).toBe(".א");
    const labelLeft = Math.min(...label.map((g) => g.transform[4]));
    expect(Math.max(...list.filter((g) => g.word > 0).map((g) => g.transform[4]))).toBeLessThan(labelLeft);
  });
});

describe("wrapping and pages", () => {
  it("breaks greedily, ignoring the gap at a line start", () => {
    expect(wrapWords([4, 4, 4, 20, 1], [1, 1, 1, 1, 1], 9)).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 3 },
      { start: 3, end: 4 },
      { start: 4, end: 5 },
    ]);
  });

  it.each([["text", LONG], ["one endless word", "שלום".repeat(80)]])("keeps %s inside the margins", (_, text) => {
    const list = glyphs(layoutDocument(text, profile));
    expect(new Set(list.map((g) => g.line)).size).toBeGreaterThan(2);
    for (const g of list) {
      for (const [x] of glyphOutlines(g).map((o) => o.start)) {
        expect(x).toBeGreaterThan(margins.left - 5);
        expect(x).toBeLessThan(RIGHT + 5);
      }
    }
    expect(list).toHaveLength(text.replace(/\s/g, "").length);
  });

  it("continues on new A4 pages without losing text", () => {
    const scene = layoutDocument(Array.from({ length: 70 }, () => "שורה").join("\n"), profile);
    expect(scene.pages).toHaveLength(3);
    expect(items(scene)).toHaveLength(280);
    for (const page of scene.pages) {
      expect(page).toMatchObject({ width: 595.28, height: 841.89, background: { kind: "ruled" } });
      for (const g of page.items as GlyphItem[]) expect(g.transform[5]).toBeLessThan(page.height - margins.bottom + 8);
    }
  });

  it("gives empty text one empty page", () => {
    expect(layoutDocument(" \n", profile).pages.map((p) => p.items)).toEqual([[]]);
  });
});

describe("variation", () => {
  it("depends only on the input and seed", () => {
    const a = layoutDocument(LONG, profile, { seed: 5 });
    expect(layoutDocument(LONG, profile, { seed: 5 })).toEqual(a);
    expect(layoutDocument(LONG, profile, { seed: 6 })).not.toEqual(a);
  });

  it("never writes a character with the same variant twice in a row", () => {
    // Items are stored left to right, so put each line back into reading order.
    const scene = layoutDocument("ממממ ללל שלום ממלל ".repeat(15), profile);
    const last = new Map<string, string>();
    const reading = glyphs(scene).sort((a, b) => a.line - b.line || b.transform[4] - a.transform[4]);
    for (const g of reading) {
      expect(g.variantId).not.toBe(last.get(g.char));
      last.set(g.char, g.variantId);
    }
  });

  it("varies every property, and none at zero", () => {
    const spread = (amount: number): number[] => {
      const list = glyphs(layoutDocument("שלום עולם", profile, { variation: uniformVariation(amount) }));
      const properties: ((g: GlyphItem) => number)[] = [
        (g) => Math.hypot(g.transform[0], g.transform[1]),
        (g) => g.transform[2],
        (g) => g.transform[5],
        (g) => g.penWidth,
        (g) => g.opacity,
      ];
      return properties.map((of) => new Set(list.map((g) => of(g).toFixed(6).replace("-0.000000", "0.000000"))).size);
    };
    expect(spread(0)).toEqual([1, 1, 1, 1, 1]);
    for (const count of spread(1)) expect(count).toBeGreaterThan(1);
  });
});

describe("missing glyphs", () => {
  it("leaves a placeholder and reports each character once", () => {
    const scene = layoutDocument("אב ж ж 😀", profile);
    expect(scene.warnings).toEqual([
      { kind: "missing-glyph", char: "ж", count: 2 },
      { kind: "missing-glyph", char: "😀", count: 1 },
    ]);
    expect(items(scene).filter((i) => i.kind === "placeholder")).toHaveLength(3);
  });

  it("borrows characters that a real profile lacks from the starter handwriting", () => {
    const own = { ...profile, isDemo: false, glyphs: { א: profile.glyphs["א"]!, "1": profile.glyphs["1"]! } };
    const text = "אב = ב ж $\\pi$";
    const scene = layoutDocument(text, own);
    expect(scene.warnings).toEqual([
      { kind: "missing-glyph", char: "ж", count: 1 },
      { kind: "fallback-glyph", char: "ב", count: 2 },
      { kind: "fallback-glyph", char: "=", count: 1 },
      { kind: "fallback-glyph", char: "π", count: 1 },
    ]);
    // Borrowed or not, the choice of variants and the jitter are the same.
    expect(scene.pages).toEqual(layoutDocument(text, profile).pages);
  });

  it("counts borrowed page numbers, and does not borrow for the starter profile itself", () => {
    const { א } = profile.glyphs;
    const bare = { ...profile, glyphs: { א: א! } };
    expect(layoutDocument("א 1", { ...bare, isDemo: false }, { pageNumbers: true }).warnings).toEqual([
      { kind: "fallback-glyph", char: "1", count: 2 },
    ]);
    expect(layoutDocument("א 1", bare).warnings).toEqual([{ kind: "missing-glyph", char: "1", count: 1 }]);
  });
});

describe("English in brackets inside Hebrew", () => {
  /** Every line of the first page as seen from left to right, with `_` between words. */
  const seen = (text: string, width: number): string[] => {
    const scene = layoutDocument(text, profile, { variation: uniformVariation(0), margins: { ...margins, left: RIGHT - width } });
    const byLine = new Map<number, GlyphItem[]>();
    for (const g of glyphs(scene)) byLine.set(g.line, [...(byLine.get(g.line) ?? []), g]);
    return [...byLine.values()].map(drawn);
  };

  it("keeps each bracket on its side of the phrase, wherever the line breaks", () => {
    const text = "לפי המשפט (Central Limit Theorem) נקבל";
    const opened = new Set<string>();
    for (let width = 70; width < 420; width += 5) {
      const lines = seen(text, width).filter((line) => /[A-Za-z]/.test(line)).map((line) => line.replace(/[א-ת]/g, ""));
      // Read line by line, the phrase is what was typed, with every bracket facing its words.
      expect(lines.join("")).toBe("(CentralLimitTheorem)");
      opened.add(lines[0]!);
    }
    expect(opened).toEqual(new Set(["(Central", "(CentralLimit", "(CentralLimitTheorem)"]));
  });

  it("also does so with a formula or a comma in the phrase", () => {
    for (const text of ["לפי (the rate λ = 3 per hour) נקבל", "לפי (first, second and third) נקבל"]) {
      const typed = /\(.*\)/.exec(text)![0].replace(/ /g, "");
      for (let width = 70; width < 300; width += 10) {
        expect(seen(text, width).map((line) => line.replace(/[א-ת]/g, "")).join("")).toBe(typed);
      }
    }
  });

  it.each([
    ["לפי (Central Limit Theorem), נקבל", "לבקנ ,(Central Limit Theorem) יפל"],
    ["לפי (Limit Theorem) (first case) נקבל", "לבקנ (first case) (Limit Theorem) יפל"],
    ["לפי Little's law (a known result) נקבל", "לבקנ Little's law (a known result) יפל"],
    ["לפי (ראו Limit Theorem) נקבל", "לבקנ (Limit Theorem ואר) יפל"],
    ["לפי (CLT) נקבל", "לבקנ (CLT) יפל"],
  ])("leaves %s in order on one line", (logical, visual) => expect(visualString(logical)).toBe(visual));
});
