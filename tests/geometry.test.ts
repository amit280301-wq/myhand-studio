import { describe, expect, it } from "vitest";
import { applyHomography, homographyFrom } from "../src/core/geometry/homography";
import { splineThrough, type XY } from "../src/core/geometry/spline";
import { createRng } from "../src/core/random/prng";

describe("homography", () => {
  it("maps the four given points, and refuses collinear ones", () => {
    const from: XY[] = [[0, 0], [100, 0], [100, 200], [0, 200]];
    const to: XY[] = [[12, 9], [210, 30], [190, 380], [5, 400]];
    const h = homographyFrom(from, to)!;
    from.forEach((p, i) => {
      const [x, y] = applyHomography(h, p);
      expect(x).toBeCloseTo(to[i]![0], 6);
      expect(y).toBeCloseTo(to[i]![1], 6);
    });
    expect(homographyFrom([[0, 0], [1, 0], [2, 0], [3, 0]], to)).toBeNull();
  });
});

describe("splineThrough", () => {
  it("passes through every control point in small steps", () => {
    const points: XY[] = [[0, 0], [1, 0.1], [1.1, 1], [0, 1.2]];
    const curve = splineThrough(points, 0.05);
    for (const [x, y] of points) {
      expect(Math.min(...curve.map((c) => Math.hypot(c[0] - x, c[1] - y)))).toBeLessThan(1e-9);
    }
    curve.slice(1).forEach((c, i) => expect(Math.hypot(c[0] - curve[i]![0], c[1] - curve[i]![1])).toBeLessThan(0.12));
  });
});

describe("createRng", () => {
  it("repeats for the same seed and differs between keys", () => {
    const draw = (seed: number, key?: string): number[] => {
      const rng = createRng(seed, key);
      return Array.from({ length: 5 }, () => rng.next());
    };
    expect(draw(1)).toEqual(draw(1));
    expect(draw(1)).not.toEqual(draw(2));
    expect(draw(1, "א")).not.toEqual(draw(1, "ב"));
  });

  it("is uniform, with a centred gaussian, and shuffles without loss", () => {
    const rng = createRng(3);
    const mean = (f: () => number): number => Array.from({ length: 20000 }, f).reduce((a, b) => a + b, 0) / 20000;
    expect(mean(() => rng.next())).toBeCloseTo(0.5, 1);
    expect(mean(() => rng.gaussian(1))).toBeCloseTo(0, 1);
    expect(mean(() => rng.gaussian(2) ** 2)).toBeCloseTo(4, 0);
    expect(rng.shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
});
