import { describe, expect, it } from "vitest";
import { anchorMarks, correctSheetBaseline } from "../src/core/handwriting/extract/sheetBaseline";
import { buildVariant } from "../src/core/handwriting/normalize";
import type { GlyphVariant } from "../src/core/handwriting/types";

/** A slanted line from `top` to `bottom`, in glyph units, y down. */
const variant = (top: number, bottom: number): GlyphVariant =>
  buildVariant([[[0, top, 0.5, 0], [0.6, bottom, 0.7, 10]]], { id: `${top}/${bottom}`, source: "sheet" });
const glyph = (char: string, top: number, bottom: number) => ({ char, attempt: 0, variant: variant(top, bottom) });

/** Written 0.2 above the line and 0.9 tall, each letter a little higher or lower. */
const BOUNCE = [-0.04, -0.02, 0, 0, 0.02, 0.04, -0.01, 0.01, 0];
const letters = [..."אבגדהחמרש"].map((char, i) => glyph(char, -1.1 + BOUNCE[i]!, -0.2 + BOUNCE[i]!));

describe("correctSheetBaseline", () => {
  it("puts the median letter on the baseline with height 1, and keeps the bounce", () => {
    const boxes = correctSheetBaseline(letters).map((g) => g.variant.box);
    boxes.forEach((box, i) => {
      expect(box.maxY).toBeCloseTo(BOUNCE[i]! / 0.9, 3);
      expect(box.maxY - box.minY).toBeCloseTo(1, 3);
    });
  });

  it("moves descenders, lamed and small marks along without measuring them", () => {
    const others = [..."ןןןןךךךךקקקקץץץץ"].map((char) => glyph(char, -1.1, 0.5));
    const result = correctSheetBaseline([...letters, ...others, glyph("ל", -1.7, -0.2), glyph("י", -1.1, -0.7)]);
    const box = (char: string) => result.find((g) => g.char === char)!.variant.box;
    expect(box("ד").maxY).toBeCloseTo(0, 3);
    expect(box("ן").maxY).toBeCloseTo(0.7 / 0.9, 3);
    expect(box("ל").minY).toBeCloseTo(-1.5 / 0.9, 3);
    expect(box("ל").maxY).toBeCloseTo(0, 3);
    expect(box("י").maxY).toBeCloseTo(-0.5 / 0.9, 3);
  });

  it("recomputes the advance and keeps the bearings, pressure and the rest of the glyph", () => {
    const [first] = correctSheetBaseline(letters);
    const { box, leftBearing, rightBearing, advance, strokes, id } = first!.variant;
    expect(first).toMatchObject({ char: "א", attempt: 0 });
    expect(id).toBe(letters[0]!.variant.id);
    expect(box.minX).toBeCloseTo(leftBearing);
    expect(box.maxX - box.minX).toBeCloseTo(0.6 / 0.9, 3);
    expect(advance).toBeCloseTo(box.maxX + rightBearing);
    expect(strokes[0]!.map((p) => p[2])).toEqual([0.5, 0.7]);
  });

  it("measures digits on a sheet without letters", () => {
    const [first] = correctSheetBaseline([..."0123456789"].map((char) => glyph(char, -1.3, -0.1)));
    expect(first!.variant.box.maxY).toBeCloseTo(0, 3);
    expect(first!.variant.box.minY).toBeCloseTo(-1, 3);
  });

  it("limits the change of size", () => {
    const height = (h: number): number => {
      const { box } = correctSheetBaseline([..."אבגדהחמר"].map((char) => glyph(char, -h, 0)))[0]!.variant;
      return box.maxY - box.minY;
    };
    expect(height(0.5)).toBeCloseTo(0.625, 3);
    expect(height(2)).toBeCloseTo(1.6, 3);
  });

  it("changes nothing with too few base characters", () => {
    const few = [...letters.slice(0, 7), ...[..."abcdefghij"].map((char) => glyph(char, -1.2, -0.2))];
    expect(correctSheetBaseline(few)).toEqual(few);
    expect(correctSheetBaseline([])).toEqual([]);
  });
});

describe("sheets without Hebrew letters or digits", () => {
  const height = ({ variant: { box } }: { variant: GlyphVariant }): number => box.maxY - box.minY;

  it.each([
    ["latin-lower", "acemnorsuvwxz", "g"],
    ["latin-upper", "ABCDEFGHIK", "Q"],
    ["greek", "αεικλνοπστυω", "φ"],
    ["math", "+×±≤≥≠∑∏∀∃", "∫"],
    ["punctuation", "!?()/\\|#%&@", "$"],
  ])("moves %s to the baseline without resizing", (_, sitting, other) => {
    // Small writing: a sheet of letters would be enlarged.
    const sheet = [...[...sitting].map((char, i) => glyph(char, -0.7, -0.15 + (BOUNCE[i % 9] ?? 0))), glyph(other, -0.7, 0.4)];
    const result = correctSheetBaseline(sheet);
    const shifts = result.map((g, i) => g.variant.box.maxY - sheet[i]!.variant.box.maxY);
    for (const shift of shifts) expect(shift).toBeCloseTo(shifts[0]!, 3);
    expect(shifts[0]).toBeGreaterThan(0.1);
    expect(shifts[0]).toBeLessThan(0.2);
    result.forEach((g, i) => expect(height(g)).toBeCloseTo(height(sheet[i]!), 3));
  });

  it("puts full stops on the baseline and comma tails just below, keeping size and variation", () => {
    const bounce = [-0.03, 0, 0.02];
    const marks = [[".", -0.04, 0], [":", -0.6, 0], [",", -0.32, 0.12], [";", -0.7, 0.12]] as const;
    const sheet = marks.flatMap(([char, top], k) => bounce.map((d) => glyph(char, top - 0.1 * (k + 1) + d, -0.1 * (k + 1) + d)));
    for (const result of [correctSheetBaseline(sheet), anchorMarks(sheet)]) {
      result.forEach((g, i) => {
        expect(g.variant.box.maxY).toBeCloseTo(marks[Math.floor(i / 3)]![2] + bounce[i % 3]!, 3);
        expect(height(g)).toBeCloseTo(height(sheet[i]!), 3);
      });
    }
  });

  it("leaves apostrophes above the line", () => {
    const [mark] = anchorMarks([glyph("'", -1.1, -0.7)]);
    expect(mark!.variant.box.maxY).toBeCloseTo(-0.7, 3);
  });
});
