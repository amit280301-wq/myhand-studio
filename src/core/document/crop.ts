/** Part of a picture, as fractions (0..1) of its width and height. */
export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const FULL_CROP: Crop = { x: 0, y: 0, width: 1, height: 1 };

/** Smaller selections are taken for stray clicks. */
const MIN_SIDE = 0.02;

type Corner = readonly [x: number, y: number];

/** The rectangle between two corners in any order, kept inside the picture; null if too small. */
export function cropBetween(a: Corner, b: Corner): Crop | null {
  const [left, right] = [clamp(Math.min(a[0], b[0])), clamp(Math.max(a[0], b[0]))];
  const [top, bottom] = [clamp(Math.min(a[1], b[1])), clamp(Math.max(a[1], b[1]))];
  if (right - left < MIN_SIDE || bottom - top < MIN_SIDE) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The crop in whole pixels, at least one each way. */
export function cropPixels(crop: Crop, image: { width: number; height: number }): Crop {
  const x = Math.min(image.width - 1, Math.round(crop.x * image.width));
  const y = Math.min(image.height - 1, Math.round(crop.y * image.height));
  return {
    x,
    y,
    width: Math.max(1, Math.round((crop.x + crop.width) * image.width) - x),
    height: Math.max(1, Math.round((crop.y + crop.height) * image.height) - y),
  };
}

const clamp = (value: number): number => Math.min(1, Math.max(0, value));
