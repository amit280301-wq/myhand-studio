/** One pen sample: x, y, pressure (0..1). */
export type Point = readonly [x: number, y: number, pressure: number];

/** One captured pen sample: as `Point`, plus milliseconds since the stroke began. */
export type SamplePoint = readonly [x: number, y: number, pressure: number, t: number];

/** RGB components, each 0..1 (the PDF convention). */
export type Rgb = readonly [r: number, g: number, b: number];

export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** One variant of one character. Baseline is y = 0, y grows downwards. */
export interface Glyph {
  strokes: SamplePoint[][];
  box: Box;
  /** Vertical correction applied on top of the captured baseline. */
  baselineOffset: number;
  leftBearing: number;
  rightBearing: number;
}

/** Everything learned about one person's handwriting. */
export interface Profile {
  version: 1;
  glyphs: Record<string, Glyph[]>;
}

/**
 * A positioned pen stroke in page space: PDF points, origin TOP-left, y down.
 * Only the PDF writers convert to PDF's bottom-left origin.
 */
export interface SceneStroke {
  points: Point[];
  color: Rgb;
  /** Nominal pen width in points, i.e. the drawn width at pressure 0.5. */
  width: number;
  wordId: number;
  /** Unique across the whole page, not only within the word. */
  glyphId: number;
}

export interface ScenePage {
  width: number;
  height: number;
  strokes: SceneStroke[];
}

export interface Scene {
  pages: ScenePage[];
}

export const A4 = { width: 595.28, height: 841.89 } as const;
