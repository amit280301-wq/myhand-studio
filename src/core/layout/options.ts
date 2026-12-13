import { A4, type Rgb } from "../types";

/** How much each property varies: 0 = not at all, 1 = natural, 2 = double. */
export interface Variation {
  size: number;
  slant: number;
  baseline: number;
  spacing: number;
  strokeWidth: number;
  ink: number;
}

export interface LayoutOptions {
  page: { width: number; height: number };
  margins: { top: number; right: number; bottom: number; left: number };
  background: "blank" | "ruled" | "grid";
  /** Distance between baselines, in points. */
  linePitch: number;
  /** Height of one glyph unit (the x-height), in points. */
  glyphSize: number;
  /** Nominal pen width in points. */
  penWidth: number;
  ink: Rgb;
  seed: number;
  variation: Variation;
}

export const uniformVariation = (amount: number): Variation => ({
  size: amount,
  slant: amount,
  baseline: amount,
  spacing: amount,
  strokeWidth: amount,
  ink: amount,
});

export const BLUE_INK: Rgb = [0.1, 0.22, 0.62];

export const DEFAULT_OPTIONS: LayoutOptions = {
  page: A4,
  margins: { top: 62, right: 48, bottom: 48, left: 44 },
  background: "ruled",
  linePitch: 25,
  glyphSize: 9.5,
  penWidth: 1.05,
  ink: BLUE_INK,
  seed: 1,
  variation: uniformVariation(1),
};
