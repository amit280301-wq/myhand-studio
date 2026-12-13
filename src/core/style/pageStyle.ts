import { DEFAULT_PAGE, type PageSettings } from "../document/document";
import { BLACK_INK, BLUE_INK } from "../layout/options";
import type { Rgb } from "../types";

/** The part of the page settings that can be learned from a finished page. */
export type StyleValues = Pick<PageSettings, "margins" | "linePitch" | "sectionIndent"> & {
  background: "blank" | "ruled" | "grid";
  /** Set by built-in styles only; without it the ink stays as it is. */
  ink?: Rgb;
} & Partial<Pick<PageSettings, "glyphSize" | "penWidth">>; // Optional like the ink: without them the writing keeps its size.

/** A named preset, saved once the user has confirmed its values. */
export interface PageStyle extends StyleValues {
  id: string;
  name: string;
  createdAt: string;
}

/** Takes over the style's values and keeps everything else, such as the ink. */
export function applyStyle(page: PageSettings, style: StyleValues): PageSettings {
  const { margins, linePitch, sectionIndent, background, ink = page.ink, glyphSize = page.glyphSize, penWidth = page.penWidth } = style;
  return { ...page, margins: { ...margins }, linePitch, sectionIndent, background, ink, glyphSize, penWidth };
}

/** Always available, and not stored. */
export const BUILT_IN_STYLES: readonly PageStyle[] = [
  {
    id: "built-in/default",
    name: "ברירת מחדל (שורות)",
    createdAt: "",
    margins: DEFAULT_PAGE.margins,
    linePitch: DEFAULT_PAGE.linePitch,
    sectionIndent: DEFAULT_PAGE.sectionIndent,
    background: "ruled",
    ink: BLUE_INK,
  },
  {
    // Measured from the owner's submissions, scaled to A4. The first line is on the second grid line.
    id: "built-in/measured-grid",
    name: "סגנון דף מדוד (משבצות)",
    createdAt: "",
    margins: { top: 55.2, right: 32, bottom: 44, left: 32 },
    linePitch: 27.6,
    sectionIndent: 26,
    background: "grid",
    ink: BLACK_INK,
    glyphSize: 14.4,
    penWidth: 1.4,
  },
];
