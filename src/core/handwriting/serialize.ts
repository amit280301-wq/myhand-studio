import type { SamplePoint } from "../types";
import { buildVariant } from "./normalize";
import { PROFILE_VERSION, type GlyphVariant, type HandwritingProfile, type Stroke, type VariantSource } from "./types";

const FORMAT = "myhand-profile";

export type ImportResult =
  | { ok: true; profile: HandwritingProfile }
  | { ok: false; error: string };

export function exportProfile(profile: HandwritingProfile): string {
  return JSON.stringify({ format: FORMAT, version: PROFILE_VERSION, profile });
}

/** Parses and checks an exported profile. Derived fields (box, advance) are recomputed. */
export function importProfile(json: string): ImportResult {
  try {
    return { ok: true, profile: parseFile(JSON.parse(json)) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

type Fields = Record<string, unknown>;

function parseFile(data: unknown): HandwritingProfile {
  const file = object(data, "file");
  if (file.format !== FORMAT) throw new Error("not a MyHand profile file");
  if (file.version !== PROFILE_VERSION) throw new Error(`unsupported profile version: ${String(file.version)}`);
  const profile = object(file.profile, "profile");
  const glyphs: HandwritingProfile["glyphs"] = {};
  for (const [char, variants] of Object.entries(object(profile.glyphs, "glyphs"))) {
    if ([...char].length !== 1) throw new Error(`glyphs: "${char}" is not a single character`);
    const parsed = array(variants, `glyphs[${char}]`).map((v, i) => parseVariant(v, `glyphs[${char}][${i}]`));
    if (new Set(parsed.map((v) => v.id)).size !== parsed.length) {
      throw new Error(`glyphs[${char}]: duplicate variant id`);
    }
    if (parsed.length > 0) glyphs[char] = parsed;
  }
  return {
    version: PROFILE_VERSION,
    id: string(profile.id, "id"),
    name: string(profile.name, "name"),
    isDemo: profile.isDemo === true,
    createdAt: date(profile.createdAt, "createdAt"),
    updatedAt: date(profile.updatedAt, "updatedAt"),
    glyphs,
  };
}

const SOURCES: readonly VariantSource[] = ["demo", "pad", "sheet"];

function parseVariant(data: unknown, path: string): GlyphVariant {
  const variant = object(data, path);
  const source = SOURCES.find((s) => s === variant.source);
  if (!source) throw new Error(`${path}.source: unknown value`);
  const strokes = array(variant.strokes, `${path}.strokes`).map((stroke, i): Stroke => {
    const points = array(stroke, `${path}.strokes[${i}]`).map((p) => parsePoint(p, `${path}.strokes[${i}]`));
    if (points.length === 0) throw new Error(`${path}.strokes[${i}]: empty stroke`);
    return points;
  });
  if (strokes.length === 0) throw new Error(`${path}: no strokes`);
  return buildVariant(strokes, {
    id: string(variant.id, `${path}.id`),
    source,
    leftBearing: number(variant.leftBearing, `${path}.leftBearing`),
    rightBearing: number(variant.rightBearing, `${path}.rightBearing`),
  });
}

function parsePoint(data: unknown, path: string): SamplePoint {
  const values = array(data, path);
  if (values.length !== 4) throw new Error(`${path}: a point needs 4 numbers`);
  const [x, y, p, t] = values.map((v) => number(v, path)) as [number, number, number, number];
  if (p < 0 || p > 1) throw new Error(`${path}: pressure must be between 0 and 1`);
  return [x, y, p, t];
}

function object(value: unknown, path: string): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${path}: expected an object`);
  return value as Fields;
}

function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${path}: expected a list`);
  return value;
}

function string(value: unknown, path: string): string {
  if (typeof value !== "string" || value === "") throw new Error(`${path}: expected text`);
  return value;
}

/** The bound rejects values that would break rendering; real glyphs stay under 10. */
function number(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > 1e6) {
    throw new Error(`${path}: expected a number`);
  }
  return value;
}

function date(value: unknown, path: string): string {
  const text = string(value, path);
  if (Number.isNaN(Date.parse(text))) throw new Error(`${path}: expected a date`);
  return text;
}
