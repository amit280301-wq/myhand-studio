import type { Rgb } from "../types";
import type { ScenePage } from "./scene";

export const RULE_COLOR: Rgb = [0.765, 0.84, 0.918];
export const RULE_WIDTH = 0.5;

export interface RuleLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** The printed lines of ruled or grid paper, in page space. Preview and export both draw these. */
export function pageRules({ background, width, height }: ScenePage): RuleLine[] {
  if (background.kind !== "ruled" && background.kind !== "grid") return [];
  const { top, spacing } = background;
  const lines: RuleLine[] = [];
  for (let y = top; y < height; y += spacing) lines.push({ x1: 0, y1: y, x2: width, y2: y });
  if (background.kind === "grid") {
    for (let x = spacing / 2; x < width; x += spacing) lines.push({ x1: x, y1: 0, x2: x, y2: height });
  }
  return lines;
}
