import { pressureForWidthRatio } from "../../geometry/outline";
import type { XY } from "../../geometry/spline";
import type { SheetCell } from "../calibration/layout";
import type { Stroke } from "../types";

/** How far (in points) a stroke's centre may lie outside its cell. */
const TOLERANCE = 3;

/**
 * Assigns strokes (in sheet points) to the cell that contains most of their points.
 * Strokes outside every cell, such as notes in the margin, are dropped.
 * O(points x cells).
 */
export function assignStrokes(strokes: readonly Stroke[], cells: readonly SheetCell[]): Map<SheetCell, Stroke[]> {
  const result = new Map<SheetCell, Stroke[]>();
  for (const stroke of strokes) {
    let best: SheetCell | undefined;
    let bestCount = stroke.length / 2;
    for (const cell of cells) {
      const { minX, minY, maxX, maxY } = cell.box;
      const count = stroke.filter(
        ([x, y]) => x > minX && x < maxX && y > minY - TOLERANCE && y < maxY + TOLERANCE,
      ).length;
      if (count > bestCount) {
        best = cell;
        bestCount = count;
      }
    }
    if (!best) continue;
    const assigned = result.get(best);
    if (assigned) assigned.push(stroke);
    else result.set(best, [stroke]);
  }
  return result;
}

export interface PenSegment {
  points: readonly XY[];
  width: number;
}

const SAMPLE_MS = 8;

/**
 * Turns drawn lines into strokes. Drawing apps often export one pen stroke as many
 * short lines of varying width; lines that start where the last one ended are joined,
 * and width relative to the median becomes pressure. O(n log n) in segments.
 */
export function joinSegments(segments: readonly PenSegment[]): Stroke[] {
  const widths = segments.map((s) => s.width).sort((a, b) => a - b);
  const typical = widths[widths.length >> 1] || 1;
  const strokes: Stroke[] = [];
  for (const { points, width } of segments) {
    const first = points[0];
    if (!first) continue;
    const pressure = pressureForWidthRatio(width / typical);
    const open = strokes.at(-1);
    const end = open?.at(-1);
    const continues = end !== undefined && Math.hypot(first[0] - end[0], first[1] - end[1]) < typical * 0.1;
    const stroke = continues && open ? open : [];
    if (stroke !== open) strokes.push(stroke);
    for (const [x, y] of continues ? points.slice(1) : points) {
      stroke.push([x, y, pressure, stroke.length * SAMPLE_MS]);
    }
  }
  return strokes;
}
