import type { RgbaImage } from "../handwriting/extract/bitmap";
import { DEFAULT_OPTIONS } from "../layout/options";
import { A4 } from "../types";
import type { StyleValues } from "./pageStyle";

/** One written line, in points from the top left of the page. */
export interface TextLine {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PageMeasurement {
  /** A best guess, for the user to check and correct. */
  values: StyleValues;
  lines: TextLine[];
  /** Which values were not visible on the page and are defaults. */
  guessed: ("linePitch" | "sectionIndent" | "bottom")[];
}

/** Points. Writing lines outside this range are not handwriting on A4. */
const MIN_PITCH = 14;
const MAX_PITCH = 50;
/** Darkness (0..1) of the faintest printed rule and of the faintest pen stroke. */
const RULE_DARKNESS = 0.06;
const INK_DARKNESS = 0.45;
/** Share of the page a rule must cross; pictures and writing may hide the rest. */
const RULE_COVERAGE = 0.45;

/**
 * Measures a rendered page as if its width were that of A4, since the result is used on A4.
 * O(pixels) time, O(pixels) space.
 */
export function measurePage(image: RgbaImage): PageMeasurement {
  const scale = A4.width / image.width;
  const { ink, light } = classify(image);
  const rows = rulePositions(light, image.width, image.height, "row");
  const columns = rulePositions(light, image.width, image.height, "column");
  const background = rows.length < 4 ? "blank" : columns.length < 4 ? "ruled" : "grid";

  const defaults = DEFAULT_OPTIONS;
  const lines = findLines(ink, image.width, image.height, scale);
  const rulePitch = background === "blank" ? null : ruleGap(rows) * scale;
  const pitch = linePitch(lines, rulePitch);
  const guessed: PageMeasurement["guessed"] = [];
  if (pitch === null) guessed.push("linePitch");
  if (lines.length === 0) {
    const { margins, sectionIndent } = defaults;
    const values = { margins, sectionIndent, background, linePitch: pitch ?? defaults.linePitch } as const;
    return { values, lines, guessed: [...guessed, "sectionIndent", "bottom"] };
  }

  const height = image.height * scale;
  const rightEdge = percentile(lines.map((l) => l.right), 0.9);
  const leftEdge = percentile(lines.map((l) => l.left), 0.1);
  const indent = sectionIndent(lines, rightEdge);
  if (indent === null) guessed.push("sectionIndent");
  // A half-empty page says nothing about the bottom margin.
  const last = Math.max(...lines.map((l) => l.bottom));
  const full = last > height * 0.8;
  if (!full) guessed.push("bottom");
  const values: StyleValues = {
    margins: {
      top: limit(lines[0]!.bottom),
      right: limit(A4.width - rightEdge),
      bottom: full ? limit(height - last) : defaults.margins.bottom,
      left: limit(leftEdge),
    },
    linePitch: tenth(pitch ?? defaults.linePitch),
    sectionIndent: indent === null ? defaults.sectionIndent : Math.round(indent),
    background,
  };
  return { values, lines, guessed };
}

/** Separates pen strokes from the lighter marks that may be printed rules. Highlighter is neither. */
function classify({ data, width, height }: RgbaImage): { ink: Uint8Array; light: Uint8Array } {
  const ink = new Uint8Array(width * height);
  const light = new Uint8Array(width * height);
  for (let i = 0; i < ink.length; i++) {
    const [r, g, b] = [data[4 * i]! / 255, data[4 * i + 1]! / 255, data[4 * i + 2]! / 255];
    const darkness = 1 - (0.3 * r + 0.59 * g + 0.11 * b);
    const yellow = Math.min(r, g) - b > 0.25;
    if (darkness > INK_DARKNESS) ink[i] = 1;
    else if (darkness > RULE_DARKNESS && !yellow) light[i] = 1;
  }
  return { ink, light };
}

/** Centres of the rows or columns that are printed most of the way across, in pixels. */
function rulePositions(light: Uint8Array, width: number, height: number, axis: "row" | "column"): number[] {
  const counts = new Float64Array(axis === "row" ? height : width);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) counts[axis === "row" ? y : x]! += light[i]!;
  }
  const needed = RULE_COVERAGE * (axis === "row" ? width : height);
  return runs(counts.length, (i) => counts[i]! >= needed)
    .filter(([start, end]) => end - start < counts.length * 0.01)
    .map(([start, end]) => (start + end - 1) / 2);
}

/** Splits the page into written lines at the rows with (almost) no ink. */
function findLines(ink: Uint8Array, width: number, height: number, scale: number): TextLine[] {
  const counts = Array.from({ length: height }, (_, y) => {
    let count = 0;
    for (let i = y * width; i < (y + 1) * width; i++) count += ink[i]!;
    return count;
  });
  const quiet = percentile(counts.filter((c) => c > 0), 0.5) * 0.2;
  const minHeight = 5 / scale;
  return runs(height, (y) => counts[y]! > quiet)
    .filter(([start, end]) => end - start >= minHeight)
    .flatMap(([start, end]): TextLine[] => {
      const extent = inkExtent(ink, width, start, end);
      if (!extent) return [];
      const bottom = baselineOf(counts, start, end);
      return [{ top: start * scale, bottom: bottom * scale, left: extent[0] * scale, right: extent[1] * scale }];
    });
}

/** Leftmost and rightmost ink, ignoring specks. */
function inkExtent(ink: Uint8Array, width: number, start: number, end: number): [number, number] | null {
  const columns = new Uint32Array(width);
  let total = 0;
  for (let y = start; y < end; y++) {
    for (let x = 0; x < width; x++) {
      columns[x]! += ink[y * width + x]!;
      total += ink[y * width + x]!;
    }
  }
  const trim = total * 0.002;
  let [left, right, sum] = [0, width - 1, 0];
  while (left < width && (sum += columns[left]!) <= trim) left++;
  sum = 0;
  while (right > left && (sum += columns[right]!) <= trim) right--;
  return right > left ? [left, right + 1] : null;
}

/** The row that most of a line's ink stands on; descenders below it hold little ink. */
function baselineOf(counts: readonly number[], start: number, end: number): number {
  let total = 0;
  for (let y = start; y < end; y++) total += counts[y]!;
  let sum = 0;
  for (let y = start; y < end; y++) if ((sum += counts[y]!) >= total * 0.93) return y + 1;
  return end;
}

/** The usual distance between neighbouring lines; on printed paper a whole number of rules. */
function linePitch(lines: readonly TextLine[], rulePitch: number | null): number | null {
  const gaps = lines
    .slice(1)
    .map((line, i) => line.bottom - lines[i]!.bottom)
    .filter((gap) => gap >= MIN_PITCH && gap <= MAX_PITCH);
  const written = gaps.length >= 2 ? densest(gaps) : null;
  if (rulePitch === null) return written;
  const fits = (pitch: number): boolean => pitch >= MIN_PITCH && pitch <= MAX_PITCH;
  if (written === null) return fits(rulePitch) ? rulePitch : null;
  const onRules = Math.max(1, Math.round(written / rulePitch)) * rulePitch;
  return [onRules, rulePitch].find(fits) ?? written;
}

/** The mean of the values in the most crowded window: blank lines and formulas do not shift it. */
function densest(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  let best: number[] = [];
  for (const low of sorted) {
    const inside = sorted.filter((v) => v >= low && v <= low * 1.2);
    if (inside.length > best.length) best = inside;
  }
  return best.reduce((sum, v) => sum + v, 0) / best.length;
}

/** How far indented lines start from the right edge, or null when none are. */
function sectionIndent(lines: readonly TextLine[], rightEdge: number): number | null {
  const insets = lines.map((line) => rightEdge - line.right).filter((inset) => inset > 10 && inset < 80);
  return insets.length >= 2 ? densest(insets) : null;
}

/** Half-open ranges of consecutive indices that pass the test. */
function runs(length: number, test: (index: number) => boolean): [start: number, end: number][] {
  const found: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= length; i++) {
    const inside = i < length && test(i);
    if (inside && start < 0) start = i;
    if (!inside && start >= 0) {
      found.push([start, i]);
      start = -1;
    }
  }
  return found;
}

/** The usual distance between rules; pictures and writing can hide some of them. */
const ruleGap = (positions: readonly number[]): number => densest(positions.slice(1).map((p, i) => p - positions[i]!));

function percentile(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.round((sorted.length - 1) * share)] ?? 0;
}

const tenth = (value: number): number => Math.round(value * 10) / 10;
/** The same limits as the form. */
const limit = (value: number): number => Math.round(Math.min(200, Math.max(0, value)));
