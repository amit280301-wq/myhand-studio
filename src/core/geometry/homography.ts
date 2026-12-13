import type { XY } from "./spline";

/** Row-major 3x3 projective map; the last element is 1. */
export type Homography = readonly number[];

export function applyHomography(h: Homography, [x, y]: XY): XY {
  const w = h[6]! * x + h[7]! * y + h[8]!;
  return [(h[0]! * x + h[1]! * y + h[2]!) / w, (h[3]! * x + h[4]! * y + h[5]!) / w];
}

/** The projective map taking four points to four others. Null if three are collinear. */
export function homographyFrom(from: readonly XY[], to: readonly XY[]): Homography | null {
  const rows: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i]!;
    const [u, v] = to[i]!;
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  const solution = solve(rows);
  return solution && [...solution, 1];
}

/** Gaussian elimination with partial pivoting on an n x (n+1) matrix. O(n^3). */
function solve(m: number[][]): number[] | null {
  const n = m.length;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(m[row]![col]!) > Math.abs(m[pivot]![col]!)) pivot = row;
    }
    [m[col], m[pivot]] = [m[pivot]!, m[col]!];
    const head = m[col]!;
    if (Math.abs(head[col]!) < 1e-9) return null;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const target = m[row]!;
      const factor = target[col]! / head[col]!;
      for (let k = col; k <= n; k++) target[k]! -= factor * head[k]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}
