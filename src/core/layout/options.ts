import { A4, type Rgb } from "../types";
import type { Edits, LabelMark } from "./edits";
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

export interface PictureLayout {
  /** "i1", "i2", ...: the end of the id of its item. Stays the same when pictures are reordered. */
  id: string;
  cropped: ImageAsset;
  /** Overrides the width set for the question. */
  widthFrac?: number;
}

/** What the layout has to know about a question: its pictures, and the answer written under it. */
export interface QuestionLayout {
  /** "q1", "q2", ...: the start of the ids of its items. Stays the same when questions are reordered. */
  id: string;
  /** Drawn one under the other. Only the cropped pictures reach the scene and the exported files. */
  images: readonly PictureLayout[];
  /** Width of the pictures as a share of the page, 0..1. */
  widthFrac: number;
  align: "center" | "left" | "right";
  /** Free lines between the last picture and the answer. On lined paper, the answer starts on the nearest rule. */
  gapLines: number;
  startOnNewPage: boolean;
  /**
   * What is under a picture follows it wherever it is moved, and the answer starts on the same page
   * as the last one. Otherwise pictures move freely and the rest stays where it is.
   */
  keepWithAnswer: boolean;
  answer: string;
}

export interface LayoutOptions {
  page: { width: number; height: number };
  margins: { top: number; right: number; bottom: number; left: number };
  background: "blank" | "ruled" | "grid" | "image";
  /** Paper for the "image" background; without it the page is blank. */
  backgroundImage: ImageAsset | null;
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
  /** Hand-drawn marks around all section labels. */
  labelMark: LabelMark;
  pageNumbers: boolean;
  edits: Edits;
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
  linePitch: 25,
  paragraphSpacing: 0,
  sectionIndent: 21,
  mathAlign: "center",
  glyphSize: 9.5,
  penWidth: 1.05,
  ink: BLUE_INK,
  seed: 1,
  variation: uniformVariation(1),
  labelMark: "none",
  pageNumbers: false,
  edits: {},
};
