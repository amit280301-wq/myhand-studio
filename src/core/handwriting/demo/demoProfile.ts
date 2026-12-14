import { splineThrough, type XY } from "../../geometry/spline";
import { createRng, type Rng } from "../../random/prng";
import type { SamplePoint } from "../../types";
import { buildVariant } from "../normalize";
import { createProfile } from "../profile";
import { TARGET_VARIANTS, type GlyphVariant, type HandwritingProfile, type Stroke } from "../types";
import { MATH_SHAPES } from "./mathShapes";
import { DEMO_SHAPES } from "./shapes";

export const DEMO_PROFILE_NAME = "כתב יד לדוגמה (דמו)";
const DEMO_SEED = 20240;
const SHAPES: Readonly<Record<string, string>> = { ...DEMO_SHAPES, ...MATH_SHAPES };
const SAMPLE_STEP = 0.06;
const SAMPLE_MS = 8;

/** The starter profile: made-up handwriting, so the app works before any capture. */
export function createDemoProfile(id: string, now: string, seed = DEMO_SEED): HandwritingProfile {
  const profile = createProfile(id, DEMO_PROFILE_NAME, now);
  return completeDemoProfile({ ...profile, isDemo: true }, seed);
}

let shared: HandwritingProfile["glyphs"] | undefined;

/** The starter glyphs, made once. They stand in for characters a real profile does not have yet. */
export const demoGlyphs = (): HandwritingProfile["glyphs"] => (shared ??= createDemoProfile("fallback", "").glyphs);

/** Adds the characters a starter profile saved by an older version does not have yet. */
export function completeDemoProfile(profile: HandwritingProfile, seed = DEMO_SEED): HandwritingProfile {
  const missing = profile.isDemo ? Object.keys(SHAPES).filter((char) => !profile.glyphs[char]) : [];
  if (missing.length === 0) return profile;
  const glyphs = { ...profile.glyphs };
  for (const char of missing) {
    glyphs[char] = Array.from({ length: TARGET_VARIANTS }, (_, i) => demoVariant(char, i, seed));
  }
  return { ...profile, glyphs };
}

function demoVariant(char: string, index: number, seed: number): GlyphVariant {
  const rng = createRng(seed, `${char}/${index}`);
  const warp = randomWarp(rng);
  const strokes = demoShape(char).map((pieces) => {
    const moved = pieces.map((piece) => piece.map(warp));
    // Neighbouring pieces share their corner point, so it has to move once, not twice.
    moved.forEach((piece, i) => {
      if (i > 0) piece[0] = moved[i - 1]!.at(-1)!;
    });
    return addPressure(samplePieces(moved), rng);
  });
  return buildVariant(strokes, { id: `demo-${index}`, source: "demo" });
}

/** The undistorted pen path in glyph units, y down. Also used to label the sheet. */
export function demoSkeleton(char: string): XY[][] {
  return demoShape(char).map(samplePieces);
}

/** Strokes, each a list of smooth pieces that meet at sharp corners. */
function demoShape(char: string): XY[][][] {
  const shape = SHAPES[char];
  if (shape === undefined) throw new Error(`No demo shape for "${char}"`);
  return shape.split("|").map((stroke) => {
    const pieces: XY[][] = [[]];
    for (const token of stroke.split(" ")) {
      const [x, y] = token.replace("*", "").split(",").map(Number) as [number, number];
      const point: XY = [x, -y];
      pieces.at(-1)!.push(point);
      if (token.endsWith("*")) pieces.push([point]);
    }
    return pieces;
  });
}

const samplePieces = (pieces: readonly XY[][]): XY[] =>
  pieces.flatMap((piece, i) => splineThrough(piece, SAMPLE_STEP).slice(i === 0 ? 0 : 1));

/** Size, slant and rotation change per variant; every control point also moves a little. */
function randomWarp(rng: Rng): (point: XY) => XY {
  const scaleX = 1 + rng.gaussian(0.05);
  const scaleY = 1 + rng.gaussian(0.035);
  const slant = 0.06 + rng.gaussian(0.04);
  const angle = rng.gaussian(0.025);
  return ([x, y]) => {
    const jx = x * scaleX - y * slant + rng.gaussian(0.014);
    const jy = y * scaleY + rng.gaussian(0.014);
    return [jx * Math.cos(angle) - jy * Math.sin(angle), jx * Math.sin(angle) + jy * Math.cos(angle)];
  };
}

/** Pressure drifts slowly and drops where the pen lands and lifts. */
function addPressure(points: readonly XY[], rng: Rng): Stroke {
  const base = 0.5 + rng.gaussian(0.04);
  const phase = rng.range(0, 2 * Math.PI);
  const last = Math.max(1, points.length - 1);
  return points.map(([x, y], i): SamplePoint => {
    const u = i / last;
    const taper = 0.16 * Math.max(0, 1 - u / 0.12) + 0.24 * Math.max(0, 1 - (1 - u) / 0.2);
    const pressure = base + 0.07 * Math.sin(phase + u * 5) - (points.length > 3 ? taper : 0);
    return [x, y, Math.min(1, Math.max(0.1, pressure)), i * SAMPLE_MS];
  });
}
