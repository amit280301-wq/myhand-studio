import type { PageSettings } from "../document/document";

/** The part of the page settings that can be learned from a finished page. */
export type StyleValues = Pick<PageSettings, "margins" | "linePitch" | "sectionIndent"> & {
  background: "blank" | "ruled" | "grid";
};

/** A named preset, saved once the user has confirmed its values. */
export interface PageStyle extends StyleValues {
  id: string;
  name: string;
  createdAt: string;
}

/** Takes over the style's values and keeps everything else, such as the ink. */
export function applyStyle(page: PageSettings, { margins, linePitch, sectionIndent, background }: StyleValues): PageSettings {
  return { ...page, margins: { ...margins }, linePitch, sectionIndent, background };
}
