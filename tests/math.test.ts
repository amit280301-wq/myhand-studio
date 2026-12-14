import { OPS, getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { createScenePdf } from "../src/core/export/scenePdf";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { parseBlocks } from "../src/core/layout/blocks";
import { extractMath } from "../src/core/layout/inlineMath";
import { layoutDocument } from "../src/core/layout/layout";
import { DEFAULT_OPTIONS, uniformVariation, type LayoutOptions } from "../src/core/layout/options";
import { pageRules } from "../src/core/layout/rules";
import { DRAWN, glyphOutlines, type GlyphItem, type Scene } from "../src/core/layout/scene";
import { Shaper } from "../src/core/layout/shape";
import type { MathNode } from "../src/core/math/ast";
import type { MathBox, MathPart } from "../src/core/math/box";
import { parseMath, unknownCommands } from "../src/core/math/parser";
import { BUILT_IN_STYLES, applyStyle } from "../src/core/style/pageStyle";
import { DEFAULT_PAGE } from "../src/core/document/document";
import { STOCHASTIC_SAMPLE } from "../src/ui/document/sampleText";

const profile = createDemoProfile("demo", "2026-01-01T00:00:00.000Z");
const still = { variation: uniformVariation(0) };
const write = (text: string, options: Partial<LayoutOptions> = {}): Scene => layoutDocument(text, profile, { ...still, ...options });
const glyphs = (scene: Scene, page = 0): GlyphItem[] => scene.pages[page]!.items.filter((i) => i.kind === "glyph");
const x = (g: GlyphItem): number => g.transform[4];
const drawn = (list: readonly GlyphItem[]): string => [...list].sort((a, b) => x(a) - x(b)).map((g) => g.char).join("");

describe("parser", () => {
  const sym = (char: string, cls = "ord") => ({ kind: "symbol", char, cls });

  it("reads scripts, fractions and roots", () => {
    expect(parseMath("x_i^2")).toEqual({ kind: "scripts", base: sym("x"), sup: sym("2"), sub: sym("i") });
    expect(parseMath("P_{ij}")).toMatchObject({ sub: { kind: "row", body: [sym("i"), sym("j")] }, sup: null });
    expect(parseMath("\\frac12")).toEqual({ kind: "frac", num: sym("1"), den: sym("2") });
    expect(parseMath("\\sqrt[n]{x}")).toMatchObject({ kind: "sqrt", index: sym("n"), body: { body: [sym("x")] } });
    expect(parseMath("f''")).toMatchObject({ kind: "scripts", sup: { kind: "row", body: [sym("'"), sym("'")] } });
  });

  it("reads operators with limits", () => {
    expect(parseMath("\\sum_{i=0}^{n}")).toMatchObject({ base: { kind: "bigop", char: "∑", limits: true }, sup: { body: [sym("n")] } });
    expect(parseMath("\\int_0^\\infty")).toMatchObject({ base: { char: "∫", limits: false }, sup: sym("∞"), sub: sym("0") });
    expect(parseMath("\\int\\limits_0^1")).toMatchObject({ base: { char: "∫", limits: true } });
    expect(parseMath("\\lim_{t\\to\\infty}")).toMatchObject({ base: { kind: "name", text: "lim" }, sub: { body: [sym("t"), sym("→", "rel"), sym("∞")] } });
  });

  it("reads matrices, aligned lines and sized delimiters", () => {
    const matrix = parseMath("\\begin{pmatrix} a & b \\\\ c & d \\\\ \\end{pmatrix}");
    const rows = [[sym("a"), sym("b")], [sym("c"), sym("d")]];
    expect(matrix).toEqual({ kind: "fence", left: "(", right: ")", body: { kind: "grid", align: "center", rows } });
    expect(parseMath("\\begin{bmatrix}1\\end{bmatrix}")).toMatchObject({ left: "[", right: "]" });
    expect(parseMath("\\begin{aligned} a &= b \\\\[4pt] &= c \\end{aligned}")).toMatchObject({ kind: "grid", align: "relation", rows: [[{}, {}], [{}, {}]] });
    expect(parseMath("\\left\\{ x \\right.")).toEqual({ kind: "fence", left: "{", right: "", body: sym("x") });
  });

  it("maps Greek letters, relations and arrows to characters the profile can have", () => {
    const source = "\\lambda \\mu \\rho \\pi \\sigma \\alpha \\beta \\gamma \\delta \\theta \\infty \\le \\ge \\ne \\approx \\in \\to \\Rightarrow \\cdot \\times \\pm";
    const node = parseMath(source) as Extract<MathNode, { kind: "row" }>;
    const chars = node.body.map((n) => (n.kind === "symbol" ? n.char : "?"));
    expect(chars.join("")).toBe("λμρπσαβγδθ∞≤≥≠≈∈→⇒·×±");
    for (const char of chars) expect(profile.glyphs[char], char).toBeDefined();
  });

  it.each([
    "", "{", "}", "^", "_", "x^", "\\", "\\frac", "\\frac{1", "\\sqrt[3", "\\left(", "\\right)", "\\left( a & b", "&", "\\\\",
    "\\begin{pmatrix} 1 & 2", "\\begin", "\\begin{nope} x \\end{nope}", "\\end{x}", "a^b^c_d_e", "\\text{abc", "\\foo{x}",
    "{".repeat(5000), "\\frac".repeat(5000), "x^".repeat(5000), "\\left(".repeat(5000), "\\begin{pmatrix}".repeat(500),
  ])("survives %.30s", (source) => {
    expect(() => write(`$$${source}$$`)).not.toThrow();
    expect(() => write(`שלום $${source}$ עולם`)).not.toThrow();
  });

  it("writes unknown commands by name and reports them", () => {
    expect(unknownCommands(parseMath("\\frac{\\foo}{2} + \\bar^x"))).toEqual(["\\foo", "\\bar"]);
    const scene = write("$\\foo$");
    expect(drawn(glyphs(scene))).toBe("foo");
    expect(scene.warnings).toEqual([{ kind: "unknown-command", char: "\\foo", count: 1 }]);
  });
});

describe("text with formulas", () => {
  it("tells formulas from dollar signs", () => {
    expect(extractMath("אם $x$ אז $y^2$.")).toMatchObject({ text: "אם \uFFFC אז \uFFFC.", formulas: ["x", "y^2"] });
    expect(extractMath("עלה $5 או \\$6 ולא $7")).toMatchObject({ text: "עלה $5 או $6 ולא $7", formulas: [] });
    expect(extractMath("$5 and $10").formulas).toEqual([]);
    expect(extractMath("$1 \\text{אם } x$").formulas).toHaveLength(1);
  });

  it("takes display math out of its line, also over several lines", () => {
    expect(parseBlocks("א. לכן $$a\n= b$$.\nסוף $$ פתוח\n\nועוד $$")).toEqual([
      { kind: "section", label: "א.", text: "לכן" },
      { kind: "display", source: "a\n= b." },
      { kind: "paragraph", text: "סוף $$ פתוח" },
      { kind: "gap" },
      { kind: "paragraph", text: "ועוד $$" },
    ]);
  });
});

describe("boxes", () => {
  const size = 10;
  const layout = (source: string): MathBox =>
    new Shaper(profile, { ...DEFAULT_OPTIONS, ...still, glyphSize: size }).display(source, "t", null);
  const find = (box: MathBox, name: string): MathPart =>
    box.parts.find((p) => (p.kind === "glyph" ? p.glyph.char : p.name) === name)!;
  const scaleOf = (part: MathPart): number => (part.kind === "glyph" ? part.glyph.scale : NaN);
  const inkWidth = (part: MathPart): number =>
    part.kind === "stroke" ? Math.max(...part.strokes.flat().map((p) => p[0])) : part.glyph.advance;
  const inkHeight = (part: MathPart): number => {
    const ys = part.kind === "stroke" ? part.strokes.flat().map((p) => p[1]) : [];
    return Math.max(...ys) - Math.min(...ys);
  };

  it("stacks a fraction around a bar that covers both parts", () => {
    const box = layout("\\frac{a}{bcd}");
    const bar = find(box, "frac");
    expect(find(box, "a").y).toBeLessThan(bar.y);
    expect(find(box, "b").y).toBeGreaterThan(bar.y + size);
    expect(bar.x).toBeLessThan(find(box, "b").x);
    expect(bar.x + inkWidth(bar)).toBeGreaterThan(find(box, "d").x + size / 2);
    expect(box.ascent).toBeGreaterThan(1.5 * size);
    expect(box.descent).toBeGreaterThan(size / 2);
  });

  it("makes scripts smaller and moves them off the baseline without overlap", () => {
    const box = layout("x_i^2");
    const [base, sub, sup] = [find(box, "x"), find(box, "i"), find(box, "2")];
    expect(scaleOf(sup) / scaleOf(base)).toBeCloseTo(0.68);
    expect(sup.y).toBeLessThan(-0.5 * size);
    expect(sub.y).toBeGreaterThan(0.2 * size);
    const subTop = sub.y - (sub.kind === "glyph" ? -sub.glyph.variant!.box.minY * sub.glyph.scale : 0);
    expect(subTop).toBeGreaterThan(sup.y);
    expect(scaleOf(find(layout("x^{y^{z^w}}"), "w"))).toBeGreaterThanOrEqual(0.45 * size);
  });

  it("fits a root around its content", () => {
    const [small, tall] = [layout("\\sqrt{x}"), layout("\\sqrt{\\frac{x}{y}}")];
    expect(inkHeight(find(tall, "√"))).toBeGreaterThan(inkHeight(find(small, "√")) * 1.2);
    const box = layout("\\sqrt[3]{xyz}");
    const sign = find(box, "√");
    expect(sign.x + inkWidth(sign)).toBeGreaterThan(find(box, "z").x + 0.6 * size);
    expect(find(box, "3").x).toBeLessThan(find(box, "x").x);
    expect(find(box, "3").y).toBeLessThan(0);
  });

  it("lines up matrix columns inside brackets that span all rows", () => {
    const box = layout("\\begin{pmatrix} a & b \\\\ c & d \\\\ e & f \\end{pmatrix}");
    const center = (name: string): number => find(box, name).x + inkWidth(find(box, name)) / 2;
    expect(center("a")).toBeCloseTo(center("c"));
    expect(center("b")).toBeCloseTo(center("f"));
    expect(find(box, "a").y).toBeCloseTo(find(box, "b").y);
    expect(find(box, "a").y).toBeLessThan(find(box, "c").y - size);
    expect(inkHeight(find(box, "("))).toBeGreaterThan(find(box, "e").y - find(box, "a").y + size);
    expect(find(box, "(").x).toBeLessThan(find(box, "a").x);
    expect(find(box, ")").x).toBeGreaterThan(find(box, "b").x);
  });

  it("puts limits above and below in display style only", () => {
    const box = layout("\\sum_{i}^{n} x");
    expect(find(box, "i").y).toBeGreaterThan(size);
    expect(find(box, "n").y).toBeLessThan(-size);
    expect(find(box, "i").x).toBeLessThan(inkWidth(find(box, "∑")));
    const inline = glyphs(write("$\\sum_{i}^{n} x$"));
    const at = (char: string): number => x(inline.find((g) => g.char === char)!);
    expect(at("i")).toBeGreaterThan(at("∑") + 5);
  });

  it("aligns equations at the relation", () => {
    const box = layout("\\begin{aligned} a &= b \\\\ a+c &= d \\end{aligned}");
    const equals = box.parts.filter((p) => p.kind === "glyph" && p.glyph.char === "=");
    expect(equals).toHaveLength(2);
    expect(equals[0]!.x).toBeCloseTo(equals[1]!.x);
  });

  it("keeps Hebrew in \\text readable", () => {
    expect(drawn(glyphs(write("$$\\text{אבג}$$")))).toBe("גבא");
  });
});

describe("formulas in Hebrew lines", () => {
  const SENTENCE = "מתפלג בינומית עם הפרמטרים (n=10, p=0.3), ולכן התוחלת היא E(X) = 10 · 0.3 = 3 לקוחות.";

  it("keeps bare expressions whole and in order at every line width", () => {
    let wrapped = 0;
    for (let left = 40; left < 420; left += 10) {
      const list = glyphs(write(SENTENCE, { margins: { ...DEFAULT_OPTIONS.margins, left } }));
      const lines = [...new Set(list.map((g) => g.line))].map((line) => drawn(list.filter((g) => g.line === line)));
      wrapped = Math.max(wrapped, lines.length);
      expect(lines.filter((l) => l.includes("E(X)=10·0.3=3")), `left ${left}`).toHaveLength(1);
      expect(lines.filter((l) => l.includes("(n=10,p=0.3)")), `left ${left}`).toHaveLength(1);
    }
    expect(wrapped).toBeGreaterThan(5);
  });

  it("places $...$ as one left-to-right unit", () => {
    expect(drawn(glyphs(write("תוחלת $E(X) = 10 \\cdot 0.3 = 3$, ושונות $n=10$")))).toBe("n=10תונושו,E(X)=10·0.3=3תלחות");
    expect(drawn(glyphs(write("לכן $x$ = 5 ועוד")))).toBe("דועוx=5ןכל");
  });

  it("still breaks an expression that is wider than the line, and English prose", () => {
    const long = `כלומר ${Array.from({ length: 60 }, (_, i) => i).join(" + ")} = 1`;
    const prose = `לפי ${"the central limit theorem holds and x = 5 is fine ".repeat(6)}`;
    for (const text of [long, prose]) {
      const list = glyphs(write(text));
      expect(new Set(list.map((g) => g.line)).size).toBeGreaterThan(1);
      expect(Math.min(...list.map(x))).toBeGreaterThanOrEqual(DEFAULT_OPTIONS.margins.left - 0.01);
      expect(list).toHaveLength(text.replace(/\s/g, "").length);
    }
  });
});

describe("baselines and rules", () => {
  const TEXT = "פתיח\nטקסט עם $\\frac{a}{b}$ בפנים\nעוד\n$$\\sum_{i=0}^{K} \\frac{x}{y} = 1$$\nאחרי\n\n$$\\begin{aligned} m &= \\frac{p}{q} \\\\ w &= 2 \\end{aligned}$$\nסוף";

  it.each([
    ["ruled", 25], ["ruled", 19.3], ["grid", 27.6], ["grid", 33],
  ] as const)("stand exactly on the lines of %s paper, %d pt apart", (background, linePitch) => {
    const scene = write(TEXT, { background, linePitch });
    const rules = pageRules(scene.pages[0]!).filter((r) => r.y1 === r.y2).map((r) => r.y1);
    expect(rules[1]! - rules[0]!).toBeCloseTo(linePitch);
    const onRule = (y: number): boolean => rules.some((rule) => Math.abs(rule - y) < 1e-6);
    const list = glyphs(scene);
    const standing = list.filter((g) => /[א-ת=mw]/.test(g.char) && !(g.char === "=" && g.transform[0] < 9));
    expect(standing.length).toBeGreaterThan(20);
    for (const g of standing) expect(onRule(g.transform[5]), `${g.char} at ${g.transform[5]}`).toBe(true);
  });

  it("do not drift far from the rule with natural variation", () => {
    const scene = layoutDocument("שלום עולם ועוד מילים ".repeat(60), profile, { seed: 3 });
    const { top, spacing } = scene.pages[0]!.background as { top: number; spacing: number };
    const offsets = glyphs(scene).map((g) => Math.abs(((g.transform[5] - top + spacing / 2) % spacing) - spacing / 2));
    expect(Math.max(...offsets)).toBeLessThan(0.15 * spacing);
  });

  it("leave room for tall formulas", () => {
    const list = glyphs(write("שלום\n$$\\frac{\\frac{a}{b}}{\\frac{c}{d}}$$\nעולם", { background: "blank" }));
    const extent = (line: number): [number, number] => {
      const ys = list.filter((g) => g.line === line).flatMap((g) => glyphOutlines(g).flatMap((o) => o.curves.map((c) => c.end[1])));
      return [Math.min(...ys), Math.max(...ys)];
    };
    expect(extent(1)[0]).toBeGreaterThan(extent(0)[1]);
    expect(extent(2)[0]).toBeGreaterThan(extent(1)[1]);
  });
});

describe("pages", () => {
  const MATRIX = "$$\\begin{pmatrix} a & b \\\\ c & d \\\\ e & f \\\\ g & h \\\\ i & j \\end{pmatrix}$$";

  it("never splits a display formula", () => {
    for (let lines = 15; lines < 32; lines++) {
      const scene = write(`${"שורה\n".repeat(lines)}${MATRIX}`);
      const pages = scene.pages.map((_, i) => glyphs(scene, i).filter((g) => /[a-j()]/.test(g.char)).length).filter((n) => n > 0);
      expect(pages, `${lines} lines`).toEqual([12]);
      for (const [i, page] of scene.pages.entries()) {
        for (const g of glyphs(scene, i)) {
          for (const { end } of glyphOutlines(g).flatMap((o) => o.curves)) expect(end[1]).toBeLessThan(page.height - 30);
        }
      }
    }
  });

  it("shrinks a formula that is larger than the page", () => {
    const wide = write(`$$${"x + ".repeat(200)}y$$`);
    const tall = write(`$$\\begin{pmatrix} ${"1 \\\\ ".repeat(90)} 2 \\end{pmatrix}$$`);
    for (const scene of [wide, tall]) {
      expect(scene.pages).toHaveLength(1);
      for (const g of glyphs(scene)) {
        expect(x(g)).toBeGreaterThan(DEFAULT_OPTIONS.margins.left - 1);
        expect(x(g)).toBeLessThan(DEFAULT_OPTIONS.page.width - DEFAULT_OPTIONS.margins.right);
        expect(g.transform[5]).toBeGreaterThan(0);
        expect(g.transform[5]).toBeLessThan(DEFAULT_OPTIONS.page.height - 40);
      }
    }
  });

  it("centres display math, or starts it at the left margin", () => {
    const middle = (options: Partial<LayoutOptions>): number => x(glyphs(write("$$x$$", options))[0]!);
    const { margins, page } = DEFAULT_OPTIONS;
    expect(Math.abs(middle({}) - (margins.left + page.width - margins.right) / 2)).toBeLessThan(8);
    expect(middle({ mathAlign: "left" })).toBeCloseTo(margins.left);
  });
});

describe("the sample document", () => {
  const style = BUILT_IN_STYLES.find((s) => s.name === "סגנון דף מדוד (משבצות)")!;
  const scene = layoutDocument(STOCHASTIC_SAMPLE, profile, { ...applyStyle(DEFAULT_PAGE, style), seed: 7 });

  it("is written completely, the same way every time", () => {
    expect(scene.warnings).toEqual([]);
    expect(scene.pages.flatMap((p) => p.items).filter((i) => i.kind !== "glyph")).toEqual([]);
    expect(layoutDocument(STOCHASTIC_SAMPLE, profile, { ...applyStyle(DEFAULT_PAGE, style), seed: 7 })).toEqual(scene);
    expect(layoutDocument(STOCHASTIC_SAMPLE, profile, { ...applyStyle(DEFAULT_PAGE, style), seed: 8 })).not.toEqual(scene);
    expect(scene.pages[0]!.background).toMatchObject({ kind: "grid", spacing: 27.6 });
    expect(Math.max(...scene.ink)).toBeLessThan(0.15);
  });

  it("exports every glyph and drawn stroke to the PDF as an outline", async () => {
    expect(scene.pages.flatMap((_, i) => glyphs(scene, i)).filter((g) => g.variantId === DRAWN).length).toBeGreaterThan(5);
    const task = getDocument({ data: await createScenePdf(scene), verbosity: 0 });
    const doc = await task.promise;
    expect(doc.numPages).toBe(scene.pages.length);
    for (let i = 0; i < doc.numPages; i++) {
      const { fnArray } = await (await doc.getPage(i + 1)).getOperatorList();
      expect(fnArray.filter((fn) => fn === OPS.constructPath)).toHaveLength(glyphs(scene, i).length + 1); // and the grid
      expect(fnArray).not.toContain(OPS.setFont);
    }
    await task.destroy();
  });
});

describe("\\boxed", () => {
  const RESULT = "\\pi^* = \\left(\\frac{6}{17}, \\frac{8}{17}, \\frac{3}{17}\\right)";
  type Edges = { minX: number; maxX: number; minY: number; maxY: number };
  const edges = (list: readonly GlyphItem[]): Edges => {
    const points = list.flatMap(({ strokes, transform: [a, b, c, d, e, f] }) => strokes.flat().map(([px, py]) => [a * px + c * py + e, b * px + d * py + f] as const));
    const [xs, ys] = [points.map(([px]) => px), points.map(([, py]) => py)];
    return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  };
  const split = (scene: Scene): { frames: GlyphItem[]; rest: GlyphItem[] } => ({
    frames: glyphs(scene).filter(({ char }) => char === "boxed"),
    rest: glyphs(scene).filter(({ char }) => char !== "boxed"),
  });

  it("is parsed like a group, also when it is incomplete", () => {
    expect(parseMath("\\boxed{x}")).toMatchObject({ kind: "boxed", body: { body: [{ char: "x" }] } });
    expect(parseMath("a \\Rightarrow \\boxed{b}^2")).toMatchObject({ body: [{}, {}, { kind: "scripts", base: { kind: "boxed" } }] });
    expect(parseMath("\\boxed{x")).toMatchObject({ kind: "boxed" });
    expect(parseMath("\\boxed")).toMatchObject({ kind: "boxed", body: { body: [] } });
    expect(unknownCommands(parseMath("\\boxed{\\foo}"))).toEqual(["\\foo"]);
  });

  it.each([["display", `$$\\boxed{${RESULT}}$$`], ["inline in Hebrew", `לכן קיבלנו $\\boxed{${RESULT}}$ כנדרש`]])("leaves room around the content: %s", (_, text) => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { frames, rest } = split(write(text, { seed, variation: uniformVariation(1) }));
      expect(frames).toHaveLength(1);
      const owner = frames[0]!.id.slice(0, frames[0]!.id.lastIndexOf("/"));
      const [frame, inside] = [edges(frames), edges(rest.filter(({ id }) => id.startsWith(owner)))];
      const least = 0.2 * DEFAULT_OPTIONS.glyphSize;
      expect(inside.minX - frame.minX).toBeGreaterThan(least);
      expect(frame.maxX - inside.maxX).toBeGreaterThan(least);
      expect(inside.minY - frame.minY).toBeGreaterThan(least);
      expect(frame.maxY - inside.maxY).toBeGreaterThan(least);
      // The words beside it stay outside.
      for (const g of rest.filter(({ id }) => !id.startsWith(owner))) {
        const { minX, maxX } = edges([g]);
        expect(maxX < frame.minX || minX > frame.maxX).toBe(true);
      }
    }
  });

  it("keeps the lines above and below out of the rectangle", () => {
    const { frames, rest } = split(write("שורה\nלכן $\\boxed{\\frac{a}{b}}$ כאן\nשורה"));
    const frame = edges(frames);
    expect(edges(rest.filter(({ id }) => id.startsWith("b0"))).maxY).toBeLessThan(frame.minY);
    expect(edges(rest.filter(({ id }) => id.startsWith("b2"))).minY).toBeGreaterThan(frame.maxY);
  });

  it("draws a rectangle by hand: two strokes that pass the corners, different for every seed", () => {
    const draw = (seed: number) => split(write("$$\\boxed{x+y+z}$$", { seed, variation: uniformVariation(1) })).frames[0]!;
    const { strokes, variantId } = draw(3);
    expect(variantId).toBe(DRAWN);
    expect(strokes).toHaveLength(2);
    const [down, across] = strokes as [GlyphItem["strokes"][number], GlyphItem["strokes"][number]];
    // One starts above the top edge and ends past the right edge, the other starts left of the left edge and ends below the bottom.
    expect(down[0]![1]).toBeLessThan(across[0]![1]);
    expect(across[0]![0]).toBeLessThan(down[0]![0]);
    expect(down.at(-1)![0]).toBeGreaterThan(across.at(-1)![0]);
    expect(across.at(-1)![1]).toBeGreaterThan(down.at(-1)![1]);
    expect(new Set(across.map(([, , pressure]) => pressure.toFixed(3))).size).toBeGreaterThan(5);
    expect(draw(3)).toEqual(draw(3));
    expect(draw(4).strokes).not.toEqual(strokes);
  });
});
