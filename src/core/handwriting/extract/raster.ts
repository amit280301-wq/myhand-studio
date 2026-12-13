import { pressureForWidthRatio } from "../../geometry/outline";
import { applyHomography, type Homography } from "../../geometry/homography";
import type { SamplePoint } from "../../types";
import type { SheetCell } from "../calibration/layout";
import type { Stroke } from "../types";
import { components, sampleGray, type Bitmap, type GrayImage } from "./bitmap";
import { distanceToPaper, skeletonize, traceStrokes } from "./skeleton";

/** Ink is darker than this fraction of the paper. The sheet's own lines are paler. */
const INK_THRESHOLD = 0.68;
/** Pixels per point of the resampled cell. */
const RESOLUTION = 5;
/** Skips the printed border, in points. */
const INSET = 1.6;
/** Specks smaller than this (square points) are noise. */
const MIN_INK_AREA = 0.35;
/** Characters with dots that a fine pen can make smaller than that. */
const DOTTED = new Set(".,:;!?'\"·÷%°ij");
const MIN_DOT_AREA = 0.12;
const SAMPLE_SPACING = 0.7;
const SAMPLE_MS = 8;

/**
 * Recovers pen strokes from the picture of one cell, in sheet points. Thickness
 * becomes pressure; direction and timing cannot be known. O(cell pixels).
 */
export function strokesFromRaster(gray: GrayImage, toImage: Homography, cell: SheetCell): Stroke[] {
  const originX = cell.box.minX + INSET;
  const originY = cell.box.minY + INSET;
  const bitmap = cutOut(gray, toImage, cell, originX, originY);
  if (!bitmap.data.includes(1)) return [];
  const { width } = bitmap;
  const distance = distanceToPaper(bitmap);
  const traced = traceStrokes(skeletonize(bitmap), distance);
  const radii = traced.flat().map((i) => distance[i]!).sort((a, b) => a - b);
  const typical = radii[radii.length >> 1]!;
  return traced
    .map((path) => {
      const points = path.map((i): SamplePoint => [
        originX + ((i % width) + 0.5) / RESOLUTION,
        originY + (Math.floor(i / width) + 0.5) / RESOLUTION,
        pressureForWidthRatio(distance[i]! / typical),
        0,
      ]);
      return resample(smooth(points), SAMPLE_SPACING);
    })
    .sort((a, b) => a[0]![1] - b[0]![1]);
}

function cutOut(gray: GrayImage, toImage: Homography, { box, char }: SheetCell, originX: number, originY: number): Bitmap {
  const width = Math.floor((box.maxX - INSET - originX) * RESOLUTION);
  const height = Math.floor((box.maxY - INSET - originY) * RESOLUTION);
  const bitmap: Bitmap = { width, height, data: new Uint8Array(width * height) };
  // The outermost pixels stay empty, as thinning requires.
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const [ix, iy] = applyHomography(toImage, [originX + (x + 0.5) / RESOLUTION, originY + (y + 0.5) / RESOLUTION]);
      if (sampleGray(gray, ix, iy) < INK_THRESHOLD) bitmap.data[y * width + x] = 1;
    }
  }
  const minArea = DOTTED.has(char) ? MIN_DOT_AREA : MIN_INK_AREA;
  for (const { pixels } of components(bitmap)) {
    if (pixels.length < minArea * RESOLUTION ** 2) for (const i of pixels) bitmap.data[i] = 0;
  }
  return bitmap;
}

/** Moving average that removes the pixel staircase; end points stay put. */
function smooth(points: readonly SamplePoint[]): Stroke {
  let current = [...points];
  for (let pass = 0; pass < 2; pass++) {
    current = current.map((point, i) => {
      const reach = Math.min(3, i, current.length - 1 - i);
      if (reach === 0) return point;
      const window = current.slice(i - reach, i + reach + 1);
      const mean = (k: 0 | 1 | 2): number => window.reduce((sum, p) => sum + p[k], 0) / window.length;
      return [mean(0), mean(1), mean(2), 0];
    });
  }
  return current;
}

function resample(points: readonly SamplePoint[], spacing: number): Stroke {
  const result: Stroke = [];
  points.forEach((point, i) => {
    const last = result.at(-1);
    const isEnd = i === points.length - 1;
    if (last && !isEnd && Math.hypot(point[0] - last[0], point[1] - last[1]) < spacing) return;
    result.push([point[0], point[1], point[2], result.length * SAMPLE_MS]);
  });
  return result;
}
