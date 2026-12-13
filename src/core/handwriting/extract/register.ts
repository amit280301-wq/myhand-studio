import { applyHomography, homographyFrom, type Homography } from "../../geometry/homography";
import type { XY } from "../../geometry/spline";
import { A4 } from "../../types";
import { CODE_BOXES, MARK_CENTERS, MARK_SIZE, decodePageCode, type PageCode } from "../calibration/layout";
import { components, sampleGray, threshold, type Component, type GrayImage } from "./bitmap";

export interface Registration {
  /** Maps sheet points to image pixels. */
  toImage: Homography;
  code: PageCode;
}

const MARK_LEVEL = 0.5;
/** Codes are looked for in at most this many candidate squares per image corner. */
const CANDIDATES = 2;

/**
 * Finds the corner squares and reads the page code. Handles scaling, perspective and
 * any quarter-turn. Null if the image does not show a complete sheet.
 */
export function registerSheet(gray: GrayImage): Registration | null {
  const squares = findSquares(gray);
  const { width: w, height: h } = gray;
  const byCorner = ([[0, 0], [w, 0], [w, h], [0, h]] as const).map(([cx, cy]) =>
    [...squares]
      .sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy))
      .slice(0, CANDIDATES),
  );
  const [first = [], second = [], third = [], fourth = []] = byCorner;
  for (const a of first) for (const b of second) for (const c of third) for (const d of fourth) {
    const corners = [a, b, c, d];
    if (new Set(corners).size < 4) continue;
    for (let turn = 0; turn < 4; turn++) {
      const rotated = corners.map((_, i) => corners[(i + turn) % 4]!);
      const toImage = homographyFrom(MARK_CENTERS, rotated);
      const code = toImage && readCode(gray, toImage);
      if (toImage && code) return { toImage, code };
    }
  }
  return null;
}

/** Fallback for a sheet without readable marks: assumes the page fills the image. */
export function fullPageMapping(width: number, height: number): Homography {
  return [width / A4.width, 0, 0, 0, height / A4.height, 0, 0, 0, 1];
}

function findSquares(gray: GrayImage): XY[] {
  // A sheet that fills at least half the image width, up to one that is cropped a bit.
  const expected = (MARK_SIZE / A4.width) * Math.min(gray.width, gray.height);
  return components(threshold(gray, MARK_LEVEL))
    .filter((c) => isSquare(c, expected))
    .map((c) => centroid(c, gray.width));
}

function isSquare({ pixels, minX, maxX, minY, maxY }: Component, expected: number): boolean {
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const size = Math.sqrt(pixels.length);
  return size > expected * 0.4 && size < expected * 1.5 && w / h > 0.65 && w / h < 1.55 && pixels.length / (w * h) > 0.7;
}

function centroid({ pixels }: Component, width: number): XY {
  let x = 0;
  let y = 0;
  for (const index of pixels) {
    x += (index % width) + 0.5;
    y += Math.floor(index / width) + 0.5;
  }
  return [x / pixels.length, y / pixels.length];
}

function readCode(gray: GrayImage, toImage: Homography): PageCode | null {
  const bits = CODE_BOXES.map(({ minX, maxX, minY, maxY }) => {
    let sum = 0;
    for (const u of [0.3, 0.5, 0.7]) {
      for (const v of [0.3, 0.5, 0.7]) {
        const [x, y] = applyHomography(toImage, [minX + (maxX - minX) * u, minY + (maxY - minY) * v]);
        sum += sampleGray(gray, x, y);
      }
    }
    return sum / 9 < MARK_LEVEL ? 1 : 0;
  });
  return decodePageCode(bits);
}
