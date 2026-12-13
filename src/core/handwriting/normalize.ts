import { boundingBox } from "../geometry/bbox";
import type { SamplePoint } from "../types";
import type { GlyphVariant, Stroke, VariantSource } from "./types";

/** Where the writing lines are, in the coordinates of the captured strokes. */
export interface Guides {
  baselineY: number;
  /** Distance from the baseline up to the x-height line. */
  xHeight: number;
}

export interface VariantInfo {
  id: string;
  source: VariantSource;
  leftBearing?: number;
  rightBearing?: number;
}

export const DEFAULT_BEARING = 0.12;

/** Samples closer together than this (in glyph units) carry no shape. */
const MIN_STEP = 0.012;

/** Converts captured strokes to glyph units. Returns null when there is no ink. */
export function normalizeStrokes(
  raw: readonly (readonly SamplePoint[])[],
  { baselineY, xHeight }: Guides,
  info: VariantInfo,
): GlyphVariant | null {
  if (!(xHeight > 0)) throw new Error("normalizeStrokes: xHeight must be positive");
  const strokes = raw
    .map((stroke) => stroke.map(([x, y, p, t]): SamplePoint => [x / xHeight, (y - baselineY) / xHeight, p, t]))
    .map(cleanStroke)
    .filter((stroke) => stroke.length > 0);
  return strokes.length === 0 ? null : buildVariant(strokes, info);
}

/** Wraps strokes that are already in glyph units, moving them to their left bearing. */
export function buildVariant(strokes: readonly Stroke[], info: VariantInfo): GlyphVariant {
  const { id, source, leftBearing = DEFAULT_BEARING, rightBearing = DEFAULT_BEARING } = info;
  const dx = leftBearing - boundingBox(strokes.map(toPoints)).minX;
  const placed = strokes.map((stroke) =>
    stroke.map(([x, y, p, t]): SamplePoint => [round(x + dx), round(y), round(p), Math.round(t)]),
  );
  const box = boundingBox(placed.map(toPoints));
  return {
    id,
    source,
    strokes: placed,
    box,
    leftBearing,
    rightBearing,
    advance: round(box.maxX + rightBearing),
  };
}

/** Drops invalid and near-duplicate samples, clamps pressure, starts time at 0. */
function cleanStroke(stroke: readonly SamplePoint[]): Stroke {
  const valid = stroke.filter((point) => point.every(Number.isFinite));
  const start = valid[0]?.[3] ?? 0;
  const result: Stroke = [];
  valid.forEach(([x, y, p, t], i) => {
    const last = result.at(-1);
    if (last && Math.hypot(x - last[0], y - last[1]) < MIN_STEP) {
      // The end point matters more than the sample just before it.
      if (i < valid.length - 1 || result.length === 1) return;
      result.pop();
    }
    result.push([x, y, Math.min(1, Math.max(0, p)), Math.max(0, t - start)]);
  });
  return result;
}

const toPoints = (stroke: Stroke): (readonly [number, number, number])[] =>
  stroke.map(([x, y, p]) => [x, y, p]);

/** 1/10000 of the x-height is far below what can be seen; keeps stored JSON small. */
const round = (n: number): number => Math.round(n * 10000) / 10000 + 0; // + 0 turns -0 into 0

/** Estimates pressure from speed, for devices such as a mouse that do not report it. */
export function pressureFromSpeed(stroke: readonly SamplePoint[], xHeight: number): Stroke {
  let pressure = 0.5;
  return stroke.map(([x, y, , t], i) => {
    const previous = stroke[i - 1];
    if (previous) {
      const distance = Math.hypot(x - previous[0], y - previous[1]) / xHeight;
      const speed = distance / Math.max(1, t - previous[3]); // x-heights per ms
      const target = 0.7 - 0.4 * Math.min(1, speed / 0.012);
      pressure += (target - pressure) * 0.25;
    }
    return [x, y, pressure, t];
  });
}
