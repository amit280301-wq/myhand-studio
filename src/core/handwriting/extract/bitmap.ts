/** RGBA pixels, as in the DOM's ImageData. */
export interface RgbaImage {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

/** Paper-relative brightness: about 1 on blank paper, near 0 on black ink. */
export interface GrayImage {
  width: number;
  height: number;
  data: Float32Array;
}

/** 1 = ink, 0 = paper. */
export interface Bitmap {
  width: number;
  height: number;
  data: Uint8Array;
}

export interface Component {
  pixels: number[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Brightness divided by the brightness of the paper around it, so shadows in a photo
 * do not count as ink. Paper is the 80th percentile of each block. O(pixels).
 */
export function toGray({ width, height, data }: RgbaImage): GrayImage {
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const alpha = data[i * 4 + 3]! / 255;
    const luminance = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!;
    gray[i] = (luminance * alpha) / 255 + (1 - alpha);
  }
  const block = Math.max(16, Math.round(width / 30));
  const columns = Math.ceil(width / block);
  const rows = Math.ceil(height / block);
  const paper = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const samples: number[] = [];
      for (let y = row * block; y < Math.min(height, (row + 1) * block); y += 2) {
        for (let x = column * block; x < Math.min(width, (column + 1) * block); x += 2) {
          samples.push(gray[y * width + x]!);
        }
      }
      samples.sort((a, b) => a - b);
      paper[row * columns + column] = Math.max(0.1, samples[Math.floor(samples.length * 0.8)]!);
    }
  }
  for (let y = 0; y < height; y++) {
    const gy = Math.min(rows - 1, Math.max(0, (y + 0.5) / block - 0.5));
    const y0 = Math.floor(gy);
    const y1 = Math.min(rows - 1, y0 + 1);
    for (let x = 0; x < width; x++) {
      const gx = Math.min(columns - 1, Math.max(0, (x + 0.5) / block - 0.5));
      const x0 = Math.floor(gx);
      const x1 = Math.min(columns - 1, x0 + 1);
      const top = paper[y0 * columns + x0]! * (1 - gx + x0) + paper[y0 * columns + x1]! * (gx - x0);
      const bottom = paper[y1 * columns + x0]! * (1 - gx + x0) + paper[y1 * columns + x1]! * (gx - x0);
      gray[y * width + x]! /= top * (1 - gy + y0) + bottom * (gy - y0);
    }
  }
  return { width, height, data: gray };
}

/** Bilinear sample at pixel-centre coordinates. Outside the image counts as paper. */
export function sampleGray({ width, height, data }: GrayImage, x: number, y: number): number {
  const px = x - 0.5;
  const py = y - 0.5;
  if (px < 0 || py < 0 || px > width - 1 || py > height - 1) return 1;
  const x0 = Math.min(width - 2, Math.floor(px));
  const y0 = Math.min(height - 2, Math.floor(py));
  const fx = px - x0;
  const fy = py - y0;
  const i = y0 * width + x0;
  return (
    (data[i]! * (1 - fx) + data[i + 1]! * fx) * (1 - fy) +
    (data[i + width]! * (1 - fx) + data[i + width + 1]! * fx) * fy
  );
}

export function threshold({ width, height, data }: GrayImage, level: number): Bitmap {
  return { width, height, data: Uint8Array.from(data, (v) => (v < level ? 1 : 0)) };
}

/** 8-connected groups of ink pixels. O(pixels). */
export function components({ width, height, data }: Bitmap): Component[] {
  const seen = new Uint8Array(data.length);
  const result: Component[] = [];
  for (let start = 0; start < data.length; start++) {
    if (data[start] === 0 || seen[start] === 1) continue;
    seen[start] = 1;
    const component: Component = { pixels: [start], minX: width, minY: height, maxX: 0, maxY: 0 };
    for (let k = 0; k < component.pixels.length; k++) {
      const index = component.pixels[k]!;
      const x = index % width;
      const y = (index - x) / width;
      component.minX = Math.min(component.minX, x);
      component.maxX = Math.max(component.maxX, x);
      component.minY = Math.min(component.minY, y);
      component.maxY = Math.max(component.maxY, y);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const neighbour = ny * width + nx;
          if (data[neighbour] === 1 && seen[neighbour] === 0) {
            seen[neighbour] = 1;
            component.pixels.push(neighbour);
          }
        }
      }
    }
    result.push(component);
  }
  return result;
}
