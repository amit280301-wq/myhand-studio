import type { Box } from "../types";
import { patchEdit, type Edits, type ItemEdit } from "./edits";
import { QUESTION_ID } from "./itemId";
import type { LayoutOptions } from "./options";

/** Room above the first baseline under a picture, in glyph units: tall letters plus some air. */
export const ASCENT = 2.2;
/** Least distance of a picture from the top of the page, in points. */
const MIN_IMAGE_TOP = 14;
/** Lines of the answer that must fit under a picture that is kept with it. */
const KEPT_LINES = 2;

export interface QuestionPlacement {
  box: Box;
  /** The text starts below this. */
  bottom: number;
  /** The edit as it could be carried out: the picture does not leave the page. */
  edit: Required<Pick<ItemEdit, "dx" | "dy" | "scale">>;
}

/** Centred above the text, then moved and resized around the middle of its top edge. */
export function placeQuestion(options: LayoutOptions): QuestionPlacement | null {
  const { question, page, margins, linePitch, glyphSize, edits } = options;
  if (!question) return null;
  const { image, width, keepWithAnswer = false } = question;
  const { dx = 0, dy = 0, scale = 1 } = edits[QUESTION_ID] ?? {};
  const top = Math.max(MIN_IMAGE_TOP, margins.top - linePitch);
  const room = { width: page.width - margins.left - margins.right, height: page.height - margins.bottom - top };
  const natural = Math.min((room.width * width) / image.width, room.height / image.height);

  const lines = Math.max(0, Math.floor((page.height - margins.bottom - margins.top) / linePitch) + 1 - KEPT_LINES);
  const lowest = keepWithAnswer ? Math.max(top + linePitch, margins.top + lines * linePitch - ASCENT * glyphSize) : page.height;
  const fits = Math.min(page.width / image.width, (lowest - (keepWithAnswer ? top : 0)) / image.height);
  const size = Math.min(natural * scale, fits);
  const w = image.width * size;
  const h = image.height * size;
  const center = margins.left + room.width / 2;
  const minX = clamp(center - w / 2 + dx, 0, page.width - w);
  const minY = clamp(top + dy, 0, lowest - h);
  return {
    box: { minX, minY, maxX: minX + w, maxY: minY + h },
    bottom: keepWithAnswer ? minY + h : top + image.height * natural,
    edit: { dx: minX + w / 2 - center, dy: minY - top, scale: size / natural },
  };
}

/**
 * The edits with the question's real place and size. A picture that was pushed against the
 * edge of the page would otherwise not react until it is moved back as far.
 */
export function settleQuestion(options: LayoutOptions): Edits {
  const placement = placeQuestion(options);
  return placement ? patchEdit(options.edits, QUESTION_ID, placement.edit) : options.edits;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));
