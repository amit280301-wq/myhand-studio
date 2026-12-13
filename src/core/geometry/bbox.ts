import type { Box, Point } from "../types";

/** Bounding box of all points, grown by `pad` on every side. O(n) time, O(1) space. */
export function boundingBox(strokes: readonly (readonly Point[])[], pad = 0): Box {
  const box: Box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const points of strokes) {
    for (const [x, y] of points) {
      box.minX = Math.min(box.minX, x);
      box.minY = Math.min(box.minY, y);
      box.maxX = Math.max(box.maxX, x);
      box.maxY = Math.max(box.maxY, y);
    }
  }
  if (box.minX === Infinity) throw new Error("boundingBox: no points");
  return {
    minX: box.minX - pad,
    minY: box.minY - pad,
    maxX: box.maxX + pad,
    maxY: box.maxY + pad,
  };
}
