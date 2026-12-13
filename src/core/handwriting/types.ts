import type { Box, SamplePoint } from "../types";

/** Bump when the stored shape changes, and add a migration in `serialize.ts`. */
export const PROFILE_VERSION = 1;

/** Variants per character needed for the writing to look natural. */
export const TARGET_VARIANTS = 5;

export type Stroke = SamplePoint[];

export type VariantSource = "demo" | "pad" | "sheet";

/**
 * One way of writing a character, in glyph units: 1 unit is the x-height, the
 * baseline is y = 0, y grows downwards and x = 0 is the left edge of the advance box.
 */
export interface GlyphVariant {
  id: string;
  source: VariantSource;
  strokes: Stroke[];
  /** Bounding box of the pen path (pen width not included). */
  box: Box;
  /** Blank space on each side of the ink. */
  leftBearing: number;
  rightBearing: number;
  /** leftBearing + ink width + rightBearing. */
  advance: number;
}

/** Everything learned about one person's handwriting. */
export interface HandwritingProfile {
  version: typeof PROFILE_VERSION;
  id: string;
  name: string;
  /** True for the generated starter profile. */
  isDemo: boolean;
  /** ISO 8601. */
  createdAt: string;
  updatedAt: string;
  /** Keyed by character. */
  glyphs: Record<string, GlyphVariant[]>;
}
