import { describe, expect, it } from "vitest";
import { createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { buildVariant } from "../src/core/handwriting/normalize";
import { commaDirection, mirrorVariant, type Direction } from "../src/core/handwriting/orientation";
import { exportProfile, importProfile } from "../src/core/handwriting/serialize";
import type { GlyphVariant, HandwritingProfile } from "../src/core/handwriting/types";
import { layoutDocument } from "../src/core/layout/layout";
import { uniformVariation, type LayoutOptions } from "../src/core/layout/options";
import type { GlyphItem } from "../src/core/layout/scene";

const demo = createDemoProfile("demo", "2026-01-01T00:00:00.000Z");
/** One stroke through these points, or several. */
const written = (id: string, ...strokes: [number, number][][]): GlyphVariant =>
  buildVariant(strokes.map((s) => s.map(([x, y], i) => [x, y, 0.5, i * 8])), { id, source: "sheet" });
const withGlyphs = (glyphs: Record<string, GlyphVariant[]>): HandwritingProfile => ({ ...demo, isDemo: false, glyphs: { ...demo.glyphs, ...glyphs } });

const HEBREW_COMMA = written("he", [[0, -0.2], [0.1, -0.1], [0.18, 0.12]]);
const ENGLISH_COMMA = written("en", [[0.18, -0.2], [0.1, -0.1], [0, 0.12]]);
/** The dot lies right of the tail, so only the tail shows the direction. */
const HEBREW_SEMICOLON = written("he", [[0.3, -0.7], [0.32, -0.68]], [[0, -0.2], [0.18, 0.12]]);
const hebrew = withGlyphs({ ",": [HEBREW_COMMA], ";": [HEBREW_SEMICOLON] });
const english = withGlyphs({ ",": [ENGLISH_COMMA], ";": [mirrorVariant(HEBREW_SEMICOLON)] });

const draw = (text: string, profile: HandwritingProfile, options: Partial<LayoutOptions> = {}): GlyphItem[] =>
  layoutDocument(text, profile, { variation: uniformVariation(0), ...options }).pages[0]!.items.filter((i) => i.kind === "glyph");
/** Direction of every comma and semicolon, from left to right on the page. */
const commas = (text: string, profile: HandwritingProfile): (Direction | null)[] =>
  draw(text, profile)
    .filter((g) => g.char === "," || g.char === ";")
    .sort((a, b) => a.transform[4] - b.transform[4])
    .map(commaDirection);

describe("comma direction", () => {
  it("is read from the tail, and flips with the glyph while its box and advance stay", () => {
    expect([HEBREW_COMMA, HEBREW_SEMICOLON, ENGLISH_COMMA].map(commaDirection)).toEqual(["rtl", "rtl", "ltr"]);
    expect(commaDirection(written("up", [[0, -0.2], [0, 0.1]]))).toBeNull();
    const mirrored = mirrorVariant(HEBREW_COMMA);
    expect(commaDirection(mirrored)).toBe("ltr");
    const { box, advance } = buildVariant(mirrored.strokes, mirrored);
    expect({ box, advance }).toEqual({ box: HEBREW_COMMA.box, advance: HEBREW_COMMA.advance });
  });

  it.each<[string, Direction[]]>([
    ["שלום, עולם; שוב", ["rtl", "rtl"]],
    ["Hello, world; again", ["ltr", "ltr"]],
    ["עם (n=10, p=0.3) כאן", ["ltr"]],
    ["הקבוצה {0, 1, 2} כאן", ["ltr", "ltr"]],
    ["סך 1,000 שקל", ["ltr"]],
    ["לפי $f(x, y)$ נקבל", ["ltr"]],
    ["$$f(x, y; z)$$", ["ltr", "ltr"]],
    // After an English word or a formula in a Hebrew sentence the comma is Hebrew.
    ["לפי Theorem, נקבל", ["rtl"]],
    ["עם $x$, נקבל", ["rtl"]],
    ["עם (n=10, p=0.3), לכן", ["rtl", "ltr"]],
  ])("in %s", (text, expected) => {
    // The same for someone who writes Hebrew commas, English ones, and the starter handwriting.
    for (const profile of [hebrew, english, demo]) expect(commas(text, profile)).toEqual(expected);
  });

  it("holds for a variant chosen by hand and after saving the profile", () => {
    const profile = withGlyphs({ ",": [ENGLISH_COMMA, HEBREW_COMMA] });
    const loaded = importProfile(exportProfile(profile));
    if (!loaded.ok) throw new Error(loaded.error);
    for (const text of ["א, ב", "a, b"]) {
      const comma = draw(text, loaded.profile).find((g) => g.char === ",")!;
      for (const { id } of [ENGLISH_COMMA, HEBREW_COMMA]) {
        const chosen = draw(text, loaded.profile, { edits: { [comma.id]: { variant: id } } }).find((g) => g.char === ",")!;
        expect(chosen.variantId).toBe(id);
        expect(commaDirection(chosen)).toBe(text === "a, b" ? "ltr" : "rtl");
      }
    }
  });

  it("does not mirror a question mark", () => {
    const strokes = (text: string) => draw(text, demo).find((g) => g.char === "?")!.strokes;
    expect(strokes("מה?")).toEqual(strokes("so?"));
  });
});

describe("brackets", () => {
  const OPEN = written("open", [[0.2, -1.2], [0, -0.5], [0.2, 0.2]]);
  const CLOSE = written("close", [[0, -1.2], [0.2, -0.5], [0, 0.2]]);
  /** Which way the brackets bulge, from left to right on the page: "()" when they embrace the text. */
  const shape = (text: string, profile: HandwritingProfile): string =>
    draw(text, profile)
      .filter((g) => "()".includes(g.char))
      .sort((a, b) => a.transform[4] - b.transform[4])
      .map(({ strokes: [stroke] }) => (stroke![1]![0] < stroke![0]![0] ? "(" : ")"))
      .join("");
  const { "(": _, ")": __, ...others } = demo.glyphs;
  const only = (glyphs: Record<string, GlyphVariant[]>): HandwritingProfile => ({ ...demo, glyphs: { ...others, ...glyphs } });

  it.each(["אב (גד) הו", "ab (cd) ef", "נקבל P(X) כאן", "נקבל $g$ (ו)", "עם $a(b)c$ כאן", "$$\\text{אב (גד)}$$"])("embrace the text in %s", (text) => {
    expect(shape(text, only({ "(": [OPEN], ")": [CLOSE] }))).toBe("()");
  });

  it("uses the mirrored character's glyph as it is, and flips the other one only when that is missing", () => {
    const strokesOf = (profile: HandwritingProfile) => draw("אב (ג", profile).find((g) => "()".includes(g.char))!;
    expect(strokesOf(only({ "(": [OPEN], ")": [CLOSE] }))).toMatchObject({ char: ")", strokes: CLOSE.strokes });
    expect(strokesOf(only({ "(": [OPEN] }))).toMatchObject({ char: "(", strokes: mirrorVariant(OPEN).strokes });
    expect(draw("ab (c", only({ "(": [OPEN] })).find((g) => g.char === "(")!.strokes).toEqual(OPEN.strokes);
  });
});

describe("spacing around punctuation", () => {
  /** Free space between the ink of neighbouring characters, left to right, in points. */
  const gaps = (text: string): number[] => {
    const inked = draw(text, demo)
      .map((g) => {
        const xs = g.strokes.flat().map(([x, y]) => g.transform[0] * x + g.transform[2] * y + g.transform[4]);
        return { left: Math.min(...xs), right: Math.max(...xs) };
      })
      .sort((a, b) => a.left - b.left);
    return inked.slice(1).map(({ left }, i) => left - inked[i]!.right);
  };

  it.each([...".,:;?!)"])("is tight before %s and normal after it", (mark) => {
    const [, letter, space] = gaps("nnn nnn") as [number, number, number];
    const [, , before, after] = gaps(`nnn${mark} nnn`) as [number, number, number, number];
    expect(before).toBeCloseTo(letter, 3);
    expect(after).toBeCloseTo(space, 3);
    const [spaceRtl, letterRtl] = gaps("אא א") as [number, number];
    const [afterRtl, beforeRtl] = gaps(`אא${mark} א`) as [number, number];
    expect(beforeRtl).toBeCloseTo(letterRtl, 3);
    expect(afterRtl).toBeCloseTo(spaceRtl, 3);
  });
});
