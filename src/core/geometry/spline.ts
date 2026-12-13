export type XY = readonly [x: number, y: number];

/**
 * Samples a centripetal Catmull-Rom curve through `points`, about `step` apart.
 * O(points + samples).
 */
export function splineThrough(points: readonly XY[], step: number): XY[] {
  if (points.length < 2) return [...points];
  const result: XY[] = [points[0]!];
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p0 = points[i - 1] ?? mirror(p1, p2);
    const p3 = points[i + 2] ?? mirror(p2, p1);
    const count = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 1; k <= count; k++) result.push(catmullRom(p0, p1, p2, p3, k / count));
  }
  return result;
}

const mirror = (center: XY, point: XY): XY => [2 * center[0] - point[0], 2 * center[1] - point[1]];

/** Centripetal knots avoid loops and overshoot when control points are unevenly spaced. */
function catmullRom(p0: XY, p1: XY, p2: XY, p3: XY, u: number): XY {
  const t0 = 0;
  const t1 = t0 + knot(p0, p1);
  const t2 = t1 + knot(p1, p2);
  const t3 = t2 + knot(p2, p3);
  const t = t1 + u * (t2 - t1);
  const a1 = mix(p0, p1, (t - t0) / (t1 - t0));
  const a2 = mix(p1, p2, (t - t1) / (t2 - t1));
  const a3 = mix(p2, p3, (t - t2) / (t3 - t2));
  const b1 = mix(a1, a2, (t - t0) / (t2 - t0));
  const b2 = mix(a2, a3, (t - t1) / (t3 - t1));
  return mix(b1, b2, (t - t1) / (t2 - t1));
}

const knot = (a: XY, b: XY): number => Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1])) ** 0.5;

const mix = (a: XY, b: XY, t: number): XY => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
