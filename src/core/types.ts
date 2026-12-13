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

/** Flat list of strokes, for calibration-style pages. Documents use `layout/scene.ts`. */
export interface ScenePage {
  width: number;
  height: number;
  strokes: SceneStroke[];
}

export const A4 = { width: 595.28, height: 841.89 } as const;
