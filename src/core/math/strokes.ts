import { splineThrough, type XY } from "../geometry/spline";
import type { Stroke } from "../handwriting/types";
import type { Rng } from "../random/prng";
import type { Delimiter } from "./ast";

const SAMPLE_MS = 8;

/**
 * A pen stroke through `points` (y down, in points). Pieces are smooth inside and meet
 * at sharp corners. `wobble` is how far, in points, the hand misses each control point.
 */
export function penStroke(pieces: readonly (readonly XY[])[], rng: Rng, wobble: number): Stroke {
  const path: XY[] = [];
  let corner: XY | null = null;
  for (const piece of pieces) {
    // Neighbouring pieces share their corner, which has to move once.
    const moved = piece.map(([x, y], i): XY => (i === 0 && corner ? corner : [x + rng.gaussian(wobble), y + rng.gaussian(wobble)]));
    corner = moved.at(-1)!;
    path.push(...splineThrough(moved, 1.2).slice(path.length === 0 ? 0 : 1));
  }
  const base = 0.5 + rng.gaussian(0.02);
  const phase = rng.range(0, 2 * Math.PI);
  const last = Math.max(1, path.length - 1);
  return path.map(([x, y], i) => {
    const u = i / last;
    const taper = 0.1 * Math.max(0, 1 - u / 0.08) + 0.18 * Math.max(0, 1 - (1 - u) / 0.12);
    return [x, y, base + 0.05 * Math.sin(phase + u * 5) - taper, i * SAMPLE_MS];
  });
}

/** A fraction bar from (0, 0): nearly straight, with a slight tilt and bow. */
export function barStroke(width: number, rng: Rng, amount: number): Stroke {
  const tilt = rng.gaussian(0.005 * amount) * Math.min(width, 60);
  const bow = rng.gaussian(0.012 * amount) * Math.min(width, 60);
  return penStroke([[[0, tilt], [width / 2, bow], [width, -tilt]]], rng, 0.12 * amount);
}

/**
 * The radical around a content of the given size. The overbar is at y = -ascent and runs
 * from x = `tick` (where the content starts) to `tick + width`.
 */
export function radicalStroke(tick: number, width: number, ascent: number, descent: number, rng: Rng, wobble: number): Stroke {
  const height = ascent + descent;
  return penStroke(
    [
      [[0, descent - height * 0.42], [tick * 0.24, descent - height * 0.48]],
      [[tick * 0.24, descent - height * 0.48], [tick * 0.5, descent]],
      [[tick * 0.5, descent], [tick * 0.74, descent - height * 0.5], [tick * 0.95, -ascent]],
      [[tick * 0.95, -ascent], [tick + width * 0.5, -ascent], [tick + width, -ascent]],
    ],
    rng,
    wobble,
  );
}

/** How wide a delimiter is, as a share of its height, within limits given in text sizes. */
const DELIMITER_WIDTHS: Readonly<Record<Exclude<Delimiter, "">, readonly [share: number, min: number, max: number]>> = {
  "(": [0.15, 0.24, 0.62], ")": [0.15, 0.24, 0.62], "[": [0.1, 0.24, 0.42], "]": [0.1, 0.24, 0.42],
  "{": [0.15, 0.34, 0.6], "}": [0.15, 0.34, 0.6], "|": [0, 0.04, 0.04], "‖": [0, 0.28, 0.28],
  "⟨": [0.16, 0.3, 0.6], "⟩": [0.16, 0.3, 0.6], "⌊": [0.1, 0.24, 0.42], "⌋": [0.1, 0.24, 0.42],
  "⌈": [0.1, 0.24, 0.42], "⌉": [0.1, 0.24, 0.42],
};

export function delimiterWidth(delimiter: Exclude<Delimiter, "">, height: number, size: number): number {
  const [share, min, max] = DELIMITER_WIDTHS[delimiter];
  return Math.min(max * size, Math.max(min * size, share * height));
}

/** Left-hand shapes in a unit square, y down; right-hand ones are their mirror images. */
const DELIMITER_SHAPES: Readonly<Record<string, readonly (readonly (readonly XY[])[])[]>> = {
  "(": [[[[1, 0], [0.22, 0.22], [0, 0.5], [0.2, 0.78], [0.96, 1]]]],
  "[": [[[[1, 0], [0, 0]], [[0, 0], [0.02, 0.5], [0, 1]], [[0, 1], [1, 1]]]],
  "{": [[[[1, 0], [0.5, 0.08], [0.54, 0.36], [0, 0.5]], [[0, 0.5], [0.54, 0.64], [0.5, 0.92], [1, 1]]]],
  "|": [[[[0.5, 0], [0.5, 0.5], [0.5, 1]]]],
  "‖": [[[[0, 0], [0, 0.5], [0, 1]]], [[[1, 0], [1, 0.5], [1, 1]]]],
  "⟨": [[[[1, 0], [0.5, 0.25], [0, 0.5]], [[0, 0.5], [0.5, 0.75], [1, 1]]]],
  "⌊": [[[[0, 0], [0.02, 0.5], [0, 1]], [[0, 1], [1, 1]]]],
  "⌈": [[[[1, 0], [0, 0]], [[0, 0], [0.02, 0.5], [0, 1]]]],
};
const MIRRORED: Readonly<Record<string, string>> = { ")": "(", "]": "[", "}": "{", "⟩": "⟨", "⌋": "⌊", "⌉": "⌈" };

/** Fills the box from (0, 0) to (width, height). */
export function delimiterStrokes(
  delimiter: Exclude<Delimiter, "">,
  width: number,
  height: number,
  rng: Rng,
  wobble: number,
): Stroke[] {
  const mirrored = MIRRORED[delimiter];
  return DELIMITER_SHAPES[mirrored ?? delimiter]!.map((pieces) =>
    penStroke(
      pieces.map((piece) => piece.map(([x, y]): XY => [(mirrored ? 1 - x : x) * width, y * height])),
      rng,
      wobble,
    ),
  );
}
