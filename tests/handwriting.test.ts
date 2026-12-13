import { describe, expect, it } from "vitest";
import { ALL_CHARS, CHAR_GROUPS, canonicalChar } from "../src/core/handwriting/charset";
import { charStatus, coverageReport, missingForText } from "../src/core/handwriting/coverage";
import { completeDemoProfile, createDemoProfile } from "../src/core/handwriting/demo/demoProfile";
import { DEFAULT_BEARING, normalizeStrokes, pressureFromSpeed } from "../src/core/handwriting/normalize";
import { addVariants, createProfile, removeVariant, renameProfile } from "../src/core/handwriting/profile";
import { toSvgPath, variantOutlines } from "../src/core/handwriting/render";
import { VariantSelector } from "../src/core/handwriting/selector";
import { exportProfile, importProfile } from "../src/core/handwriting/serialize";
import { TARGET_VARIANTS, type GlyphVariant } from "../src/core/handwriting/types";
import type { SamplePoint } from "../src/core/types";

const NOW = "2026-01-01T00:00:00.000Z";
const LATER = "2026-01-02T00:00:00.000Z";
const demo = createDemoProfile("demo", NOW);

const padVariant = (id: string): GlyphVariant =>
  normalizeStrokes([[[10, 100, 0.5, 0], [30, 50, 0.5, 8]]], { baselineY: 100, xHeight: 50 }, { id, source: "pad" })!;

describe("charset", () => {
  it("has all Hebrew letters with finals, and no character twice", () => {
    expect(CHAR_GROUPS.find((g) => g.id === "hebrew")!.chars).toHaveLength(27);
    expect(new Set(ALL_CHARS).size).toBe(ALL_CHARS.length);
  });

  it("maps look-alikes to supported characters", () => {
    for (const char of "״“׳’־–—−⋅µ∆Ω~") expect(ALL_CHARS).toContain(canonicalChar(char));
    expect(canonicalChar("א")).toBe("א");
  });
});

describe("normalizeStrokes", () => {
  const guides = { baselineY: 200, xHeight: 50 };

  it("puts the baseline at 0, the x-height at -1 and the ink at its left bearing", () => {
    const variant = normalizeStrokes([[[70, 150, 0.5, 1000], [120, 200, 0.7, 1016]]], guides, { id: "a", source: "pad" })!;
    expect(variant.box).toEqual({ minX: DEFAULT_BEARING, minY: -1, maxX: 1 + DEFAULT_BEARING, maxY: 0 });
    expect(variant.advance).toBeCloseTo(1 + 2 * DEFAULT_BEARING);
    expect(variant.strokes[0]!.map((p) => p[3])).toEqual([0, 16]);
  });

  it("gives the same glyph whatever the capture size", () => {
    const stroke: SamplePoint[] = [[0, 0, 0.5, 0], [10, 30, 0.5, 8], [40, 50, 0.5, 16]];
    const scaled = stroke.map(([x, y, p, t]): SamplePoint => [x * 3 + 7, y * 3 + 11, p, t]);
    const small = normalizeStrokes([stroke], { baselineY: 50, xHeight: 50 }, { id: "a", source: "pad" });
    const large = normalizeStrokes([scaled], { baselineY: 161, xHeight: 150 }, { id: "a", source: "pad" });
    expect(large).toEqual(small);
  });

  it("drops invalid and duplicate samples, clamps pressure and keeps the end point", () => {
    const raw: SamplePoint[] = [[0, 200, 2, 0], [0, 200, 1, 1], [NaN, 0, 0.5, 2], [50, 200, -1, 3], [50.1, 200, 0.5, 4]];
    const [stroke] = normalizeStrokes([raw], guides, { id: "a", source: "pad" })!.strokes;
    expect(stroke).toHaveLength(2);
    expect(stroke![0]![2]).toBe(1);
    expect(stroke![1]![0]).toBeCloseTo(50.1 / 50 + DEFAULT_BEARING);
  });

  it("keeps dots, and returns null for no ink", () => {
    expect(normalizeStrokes([[[5, 5, 0.5, 0]]], guides, { id: "a", source: "pad" })!.strokes[0]).toHaveLength(1);
    expect(normalizeStrokes([[], []], guides, { id: "a", source: "pad" })).toBeNull();
  });

  it("estimates lower pressure for faster movement", () => {
    const line = (step: number): SamplePoint[] => Array.from({ length: 20 }, (_, i) => [i * step, 0, 0.5, i * 8]);
    const end = (step: number): number => pressureFromSpeed(line(step), 50).at(-1)![2];
    expect(end(0.2)).toBeGreaterThan(end(6) + 0.2);
  });
});

describe("rendering", () => {
  it("scales with the glyph: double the size is double the outline", () => {
    const variant = demo.glyphs["א"]![0]!;
    const at = (scale: number) => variantOutlines(variant, { x: 0, baselineY: 0, scale });
    const [small, large] = [at(1), at(40)];
    large.forEach((path, i) => {
      path.curves.forEach((curve, k) => expect(curve.end[0]).toBeCloseTo(small[i]!.curves[k]!.end[0] * 40, 6));
    });
  });

  it("produces closed SVG paths, one per stroke", () => {
    const path = toSvgPath(variantOutlines(demo.glyphs["ה"]![0]!, { x: 10, baselineY: 50, scale: 20 }));
    expect(path.match(/M/g)).toHaveLength(2);
    expect(path.match(/Z/g)).toHaveLength(2);
    expect(path).not.toContain("NaN");
  });
});

describe("VariantSelector", () => {
  const picks = (selector: VariantSelector, char: string, count: number, n: number): number[] =>
    Array.from({ length: n }, () => selector.next(char, count));

  it("uses every variant once per round and never repeats back to back", () => {
    for (let seed = 0; seed < 50; seed++) {
      const sequence = picks(new VariantSelector(seed), "א", 5, 50);
      for (let i = 0; i < 50; i += 5) expect(new Set(sequence.slice(i, i + 5)).size).toBe(5);
      sequence.slice(1).forEach((pick, i) => expect(pick).not.toBe(sequence[i]));
    }
  });

  it("depends only on the seed and the character's own history", () => {
    const mixed = new VariantSelector(7);
    const interleaved = Array.from({ length: 12 }, () => {
      mixed.next("ב", 5);
      return mixed.next("א", 5);
    });
    expect(interleaved).toEqual(picks(new VariantSelector(7), "א", 5, 12));
    expect(interleaved).not.toEqual(picks(new VariantSelector(8), "א", 5, 12));
  });

  it("copes with one variant, a changing count and none", () => {
    const selector = new VariantSelector(1);
    expect(picks(selector, "א", 1, 3)).toEqual([0, 0, 0]);
    expect(Math.max(...picks(selector, "א", 3, 9))).toBe(2);
    expect(Math.max(...picks(selector, "א", 2, 9))).toBe(1);
    expect(() => selector.next("א", 0)).toThrow();
  });
});

describe("profile and coverage", () => {
  it("replaces demo variants with the user's own, one character at a time", () => {
    const one = addVariants(demo, [{ char: "א", variant: padVariant("p1") }], LATER);
    expect(one.glyphs["א"]!.map((v) => v.id)).toEqual(["p1"]);
    expect(one.glyphs["ב"]).toHaveLength(TARGET_VARIANTS);
    expect(one.updatedAt).toBe(LATER);
    expect(demo.glyphs["א"]).toHaveLength(TARGET_VARIANTS);
  });

  it("goes from missing through partial to complete", () => {
    let profile = createProfile("p", "x", NOW);
    expect(charStatus(profile, "א")).toBe("missing");
    expect(charStatus(demo, "א")).toBe("demo");
    for (let i = 0; i < TARGET_VARIANTS; i++) {
      profile = addVariants(profile, [{ char: "א", variant: padVariant(`v${i}`) }], NOW);
      expect(charStatus(profile, "א")).toBe(i + 1 < TARGET_VARIANTS ? "partial" : "complete");
    }
    const report = coverageReport(profile);
    expect(report.counts).toEqual({ missing: ALL_CHARS.length - 1, demo: 0, partial: 0, complete: 1 });
    expect(report.groups[0]!.missing).not.toContain("א");
  });

  it("removes the character with its last variant", () => {
    const profile = addVariants(createProfile("p", "x", NOW), [{ char: "א", variant: padVariant("v") }], NOW);
    expect(removeVariant(profile, "א", "v", NOW).glyphs).toEqual({});
    expect(renameProfile(profile, "y", LATER)).toMatchObject({ name: "y", updatedAt: LATER });
  });

  it("lists what a text needs but the profile lacks", () => {
    expect(missingForText(demo, "שלום World 2+2=4\n“כן”")).toEqual([]);
    expect(missingForText(demo, "ж ∈ ж é")).toEqual(["ж", "é"]);
  });
});

describe("demo profile", () => {
  it("has 5 different variants of every supported character", () => {
    expect(demo.isDemo).toBe(true);
    for (const { chars } of CHAR_GROUPS) {
      for (const char of chars) {
        const shapes = demo.glyphs[char]?.map((v) => JSON.stringify(v.strokes)) ?? [];
        expect(new Set(shapes).size, char).toBe(TARGET_VARIANTS);
      }
    }
  });

  it("adds new characters to a saved starter profile, and to no other", () => {
    const { π, ...glyphs } = demo.glyphs;
    const own = { ...glyphs, א: [padVariant("mine")] };
    expect(completeDemoProfile({ ...demo, glyphs: own }).glyphs).toEqual({ ...own, π });
    const real = { ...demo, isDemo: false, glyphs: own };
    expect(completeDemoProfile(real)).toBe(real);
  });

  it("is deterministic and has plausible proportions", () => {
    expect(createDemoProfile("demo", NOW)).toEqual(demo);
    expect(createDemoProfile("demo", NOW, 1).glyphs["א"]).not.toEqual(demo.glyphs["א"]);
    for (const variants of Object.values(demo.glyphs)) {
      for (const { box, advance } of variants) {
        expect(box.minY).toBeGreaterThan(-2);
        expect(box.maxY).toBeLessThan(0.85);
        expect(advance).toBeLessThan(1.7);
      }
    }
  });
});

describe("profile JSON", () => {
  it("survives a round trip", () => {
    expect(importProfile(exportProfile(demo))).toEqual({ ok: true, profile: demo });
  });

  // A small valid file, changed in one place per case.
  const file = () => {
    const profile = addVariants(createProfile("p", "x", NOW), [{ char: "א", variant: padVariant("v") }], NOW);
    return JSON.parse(exportProfile(profile));
  };
  it.each<[string, (f: ReturnType<typeof file>) => void]>([
    ["other format", (f) => (f.format = "x")],
    ["newer version", (f) => (f.version = 2)],
    ["no name", (f) => delete f.profile.name],
    ["bad date", (f) => (f.profile.createdAt = "yesterday")],
    ["key of two characters", (f) => (f.profile.glyphs["אב"] = [])],
    ["unknown source", (f) => (f.profile.glyphs["א"][0].source = "x")],
    ["empty stroke", (f) => (f.profile.glyphs["א"][0].strokes = [[]])],
    ["no strokes", (f) => (f.profile.glyphs["א"][0].strokes = [])],
    ["short point", (f) => (f.profile.glyphs["א"][0].strokes[0][0] = [1, 2])],
    ["text coordinate", (f) => (f.profile.glyphs["א"][0].strokes[0][0][0] = "1")],
    ["pressure over 1", (f) => (f.profile.glyphs["א"][0].strokes[0][0][2] = 3)],
    ["duplicate ids", (f) => f.profile.glyphs["א"].push(f.profile.glyphs["א"][0])],
  ])("rejects: %s", (_, damage) => {
    const data = file();
    damage(data);
    expect(importProfile(JSON.stringify(data)).ok).toBe(false);
  });

  it("rejects text that is not JSON, and recomputes derived fields", () => {
    expect(importProfile("{").ok).toBe(false);
    const data = file();
    data.profile.glyphs["א"][0].advance = 99;
    const result = importProfile(JSON.stringify(data));
    expect(result.ok && result.profile.glyphs["א"]![0]!.advance).toBeLessThan(2);
  });
});
