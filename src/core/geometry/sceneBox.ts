import type { SceneItem } from "../layout/scene";
import type { Box } from "../types";

/** The space an item takes up on the page, pen width included. */
export function itemBox(item: SceneItem): Box {
  if (item.kind === "image" || item.kind === "placeholder") return item.box;
  const [a, b, c, d, e, f] = item.transform;
  const box: Box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const stroke of item.strokes) {
    for (const [px, py] of stroke) {
      const x = a * px + c * py + e;
      const y = b * px + d * py + f;
      box.minX = Math.min(box.minX, x);
      box.minY = Math.min(box.minY, y);
      box.maxX = Math.max(box.maxX, x);
      box.maxY = Math.max(box.maxY, y);
    }
  }
  return growBox(box, item.penWidth / 2);
}

export const growBox = ({ minX, minY, maxX, maxY }: Box, pad: number): Box => ({
  minX: minX - pad,
  minY: minY - pad,
  maxX: maxX + pad,
  maxY: maxY + pad,
});

export const unionBox = (a: Box, b: Box | undefined): Box =>
  b
    ? { minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) }
    : a;
