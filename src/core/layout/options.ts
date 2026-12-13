import { A4, type Rgb } from "../types";
import type { ImageAsset } from "./scene";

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
  background: "blank" | "ruled" | "grid" | "image";
  /** Paper for the "image" background; without it the page is blank. */
  backgroundImage: ImageAsset | null;
  /** Picture at the top of the first page; `width` is its share of the writing width, 0..1. */
  question: { image: ImageAsset; width: number } | null;
  /** Distance between baselines, in points. */
  linePitch: number;
  /** Extra space between paragraphs, in lines. Whole lines on ruled and grid paper, to stay on the rules. */
  paragraphSpacing: number;
  /** Least indent of section text from its label's edge, in points. */
  sectionIndent: number;
  /** Where formulas on their own lines go between the margins. */
  mathAlign: "center" | "left";
  /** Height of one glyph unit (the x-height), in points. */
  glyphSize: number;
  /** Nominal pen width in points. */
  penWidth: number;
  ink: Rgb;
  seed: number;
  variation: Variation;
}

/** Whether the paper has printed rules, which the writing then stands on. */
export const isLined = ({ background }: Pick<LayoutOptions, "background">): boolean =>
  background === "ruled" || background === "grid";

export const uniformVariation = (amount: number): Variation => ({
  size: amount,
  slant: amount,
  baseline: amount,
  spacing: amount,
  strokeWidth: amount,
  ink: amount,
});

export const BLUE_INK: Rgb = [0.1, 0.22, 0.62];
export const BLACK_INK: Rgb = [0.09, 0.09, 0.11];

export const DEFAULT_OPTIONS: LayoutOptions = {
  page: A4,
  margins: { top: 62, right: 48, bottom: 48, left: 44 },
  background: "ruled",
  backgroundImage: null,
  question: null,
  linePitch: 25,
  paragraphSpacing: 0,
  sectionIndent: 21,
  mathAlign: "center",
  glyphSize: 9.5,
  penWidth: 1.05,
  ink: BLUE_INK,
  seed: 1,
  variation: uniformVariation(1),
};
