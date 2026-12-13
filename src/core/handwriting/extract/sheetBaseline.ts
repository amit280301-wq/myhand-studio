import { buildVariant } from "../normalize";
import type { GlyphVariant, Stroke } from "../types";

/** Letters that stand on the baseline and are one x-height tall: no ascender, descenders or small marks. */
const BASE_HEBREW = new Set("אבגדהזחטכםמנסעפצרשת");
const DIGITS = new Set("0123456789");
/** With fewer glyphs than this, one odd letter could move the whole sheet. */
const MIN_BASE_VARIANTS = 8;
const MIN_SCALE = 0.8;
const MAX_SCALE = 1.25;

/**
 * Moves the baseline to where the writer really wrote, which is often above the printed
 * line, and makes the writer's own letter height 1. The whole sheet gets the same change,
 * so the differences between variants stay.
 */
export function correctSheetBaseline<G extends { char: string; variant: GlyphVariant }>(glyphs: readonly G[]): G[] {
  const base = [BASE_HEBREW, DIGITS]
    .map((chars) => glyphs.filter(({ char }) => chars.has(char)).map(({ variant }) => variant.box))
    .find((boxes) => boxes.length >= MIN_BASE_VARIANTS);
  if (!base) return [...glyphs];
  const baseline = median(base.map(({ maxY }) => maxY));
  const height = median(base.map(({ minY, maxY }) => maxY - minY));
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, 1 / height));
  return glyphs.map((glyph) => ({ ...glyph, variant: moveBaseline(glyph.variant, baseline, scale) }));
}

function moveBaseline(variant: GlyphVariant, baseline: number, scale: number): GlyphVariant {
  const strokes = variant.strokes.map((stroke): Stroke => stroke.map(([x, y, p, t]) => [x * scale, (y - baseline) * scale, p, t]));
  return buildVariant(strokes, variant);
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}
