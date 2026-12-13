import { getStroke } from "perfect-freehand";
import type { Point } from "../types";

type XY = readonly [x: number, y: number];

/** A closed shape made of cubic Béziers; maps 1:1 to SVG `C` and PDF `c`. */
export interface CubicPath {
  start: XY;
  curves: { c1: XY; c2: XY; end: XY }[];
}

/** How strongly pressure changes the width: 0 = not at all, 1 = fully. */
const THINNING = 0.5;

/** Widest a stroke can get, relative to its nominal width (reached at pressure 1). */
export const MAX_WIDTH_FACTOR = 1 + THINNING;

/** Pressure that makes a stroke `ratio` times its nominal width. */
export const pressureForWidthRatio = (ratio: number): number =>
  Math.min(1, Math.max(0, 0.5 + (ratio - 1) / (2 * THINNING)));

/**
 * perfect-freehand has absolute pixel thresholds, so outlines are computed at this
 * pen width and scaled back. That makes the shape the same at every size.
 */
const REFERENCE_WIDTH = 16;

/**
 * Turns a pen stroke into the filled shape it leaves on paper.
 * The SVG preview and the flat PDF must both use this, so that they match.
 * O(n) time and space in the number of points.
 */
export function strokeOutline(points: readonly Point[], width: number): CubicPath {
  const scale = REFERENCE_WIDTH / width;
  const polygon = getStroke(
    points.map(([x, y, p]) => [x * scale, y * scale, p]),
    {
      size: REFERENCE_WIDTH,
      thinning: THINNING,
      smoothing: 0.5,
      streamline: 0,
      simulatePressure: false,
      last: true,
    },
  ).map(([x, y]): XY => [x! / scale, y! / scale]);
  if (polygon.length < 3) throw new Error("strokeOutline: stroke has no area");

  // Smooth the polygon: run through the edge midpoints, using each corner as the
  // control point of a quadratic curve, written as the equivalent cubic.
  const at = (i: number): XY => polygon[i % polygon.length]!;
  const start = midpoint(at(0), at(1));
  const curves: CubicPath["curves"] = [];
  let from = start;
  for (let i = 1; i <= polygon.length; i++) {
    const control = at(i);
    const end = midpoint(control, at(i + 1));
    curves.push({ c1: twoThirds(from, control), c2: twoThirds(end, control), end });
    from = end;
  }
  return { start, curves };
}

const midpoint = (a: XY, b: XY): XY => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

const twoThirds = (from: XY, to: XY): XY => [
  from[0] + ((to[0] - from[0]) * 2) / 3,
  from[1] + ((to[1] - from[1]) * 2) / 3,
];
