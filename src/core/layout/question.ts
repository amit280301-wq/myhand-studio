import type { Box } from "../types";
import { patchEdit, type Edits, type ItemEdit } from "./edits";
import { imageId } from "./itemId";
import type { LayoutOptions, QuestionLayout } from "./options";
import type { ImageItem, Scene } from "./scene";

/** Room above the first baseline under a picture, in glyph units: tall letters plus some air. */
const ASCENT = 2.2;
/** What a line of text takes up below its baseline, in glyph units. */
export const TEXT_DESCENT = 0.4;
/** Least distance of a picture from the top of the page, in points. */
const MIN_IMAGE_TOP = 14;
/** Lines of the answer that must fit under a picture that is kept with it, on a page of its own. */
const KEPT_LINES = 2;
/** Free lines between an answer and the next picture. */
const LINES_BEFORE = 1;
/** Free lines between two pictures of the same question. */
const LINES_BETWEEN = 0.35;

/** How far a page is written. */
export interface PagePosition {
  /** Nothing is on the page yet. */
  fresh: boolean;
  /** Everything above this is taken, in points. */
  y: number;
}

export interface QuestionPlacement {
  item: ImageItem;
  /** The line of the answer's first baseline, counted from the first line of the page. */
  line: number;
  /** What comes next may not reach above this. */
  bottom: number;
}

/**
 * Places picture `index` of a question under what is already on the page, then moves and resizes
 * it around the middle of its top edge. Null if it should go to the next page: it does not fit
 * here, or it is the last one and the first line of the answer, which takes up `ascent` and
 * `descent`, does not fit under it.
 */
export function placeQuestion(
  question: QuestionLayout,
  index: number,
  { fresh, y }: PagePosition,
  firstLine: { ascent: number; descent: number } | null,
  options: LayoutOptions,
): QuestionPlacement | null {
  const { page, margins, linePitch, glyphSize, edits } = options;
  const { images, align, gapLines, keepWithAnswer } = question;
  const { id: name, cropped: image, widthFrac = question.widthFrac } = images[index]!;
  const isLast = index === images.length - 1;
  const id = imageId(question.id, name);
  const { dx = 0, dy = 0, scale = 1 } = edits[id] ?? {};
  const freshTop = Math.max(MIN_IMAGE_TOP, margins.top - linePitch);
  const top = fresh ? freshTop : y + (index === 0 ? LINES_BEFORE : LINES_BETWEEN) * linePitch;
  const end = page.height - margins.bottom;
  const natural = Math.min((page.width * widthFrac) / image.width, (end - freshTop) / image.height);

  const lastLine = Math.floor((end - margins.top) / linePitch);
  const keptTop = margins.top + Math.max(0, lastLine + 1 - KEPT_LINES) * linePitch - ASCENT * glyphSize;
  const lowest = keepWithAnswer ? Math.max(freshTop + linePitch, isLast ? keptTop : end) : page.height;
  const fits = Math.min(page.width / image.width, (lowest - (keepWithAnswer ? freshTop : 0)) / image.height);
  const size = Math.min(natural * scale, fits);
  const w = image.width * size;
  const h = image.height * size;

  /** The first line of the answer under a picture that ends at `bottom`: at the wanted distance, but never touching it. */
  const lineUnder = (bottom: number, ascent = 0): number => {
    const wanted = Math.round((bottom + gapLines * linePitch + glyphSize - margins.top) / linePitch);
    const least = Math.ceil((bottom + Math.max(ASCENT * glyphSize, ascent) - margins.top) / linePitch);
    return Math.max(0, gapLines > 0 ? wanted : 0, least);
  };
  if (!fresh) {
    if (top + h > end + 1e-6) return null;
    const line = lineUnder(top + h, firstLine?.ascent);
    if (isLast && firstLine && (line > lastLine || margins.top + line * linePitch + firstLine.descent > end + TEXT_DESCENT * glyphSize)) return null;
  }

  const naturalWidth = image.width * natural;
  const center =
    align === "left" ? margins.left + naturalWidth / 2
    : align === "right" ? page.width - margins.right - naturalWidth / 2
    : (margins.left + page.width - margins.right) / 2;
  const minX = clamp(center - w / 2 + dx, 0, page.width - w);
  const minY = clamp(top + dy, 0, (fresh ? lowest : end) - h);
  // A picture moved up over the one before it does not take the answer along.
  const least = index > 0 && !fresh ? y : 0;
  const bottom = Math.max(least, keepWithAnswer ? minY + h : top + image.height * natural);
  return {
    item: {
      kind: "image",
      id,
      image: id,
      box: { minX, minY, maxX: minX + w, maxY: minY + h } satisfies Box,
      edit: { dx: minX + w / 2 - center, dy: minY - top, scale: size / natural },
    },
    line: lineUnder(bottom),
    bottom,
  };
}

/**
 * The edits with the real place and size of a picture. One that was pushed against the edge
 * of the page would otherwise not react until it is moved back as far.
 */
export function settlePicture(edits: Edits, scene: Scene, id: string): Edits {
  const item = scene.pages.flatMap(({ items }) => items).find((i): i is ImageItem => i.kind === "image" && i.id === id);
  const move: ItemEdit | undefined = item?.edit;
  return move ? patchEdit(edits, id, move) : edits;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));
