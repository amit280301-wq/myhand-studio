import { FIRST_QUESTION } from "../layout/itemId";
import { DEFAULT_OPTIONS } from "../layout/options";
import { A4 } from "../types";
import type { Fields } from "../validate";
import { createQuestion } from "./questions";

/** The item id of the picture when there was only one. */
const OLD_IMAGE_ID = "question";

const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Documents used to have one `text` and one `question` picture. They become documents with one
 * question that looks the same on the page. Others are returned as they are. The values are
 * not checked here, only moved to their new places.
 */
export function upgradeDocument(stored: Fields): Fields {
  if (stored.questions !== undefined || (stored.text === undefined && stored.question === undefined)) return stored;
  const { text, question, edits, ...rest } = stored;
  return {
    ...rest,
    questions: [{ ...createQuestion(FIRST_QUESTION), answer: text ?? "", ...(isFields(question) ? pictureFields(question, stored.page) : {}) }],
    ...(isFields(edits) ? { edits: Object.fromEntries(Object.entries(edits).map(([id, edit]) => [upgradeId(id), edit])) } : { edits }),
  };
}

const upgradeId = (id: string): string => `${FIRST_QUESTION}/${id === OLD_IMAGE_ID ? "image" : id}`;

function pictureFields({ source, crop, image, width, keepWithAnswer }: Fields, page: unknown): Fields {
  const margins = { ...DEFAULT_OPTIONS.margins, ...(isFields(page) && isFields(page.margins) ? page.margins : {}) };
  return {
    image: { source, crop, cropped: image },
    // The width was a share of the space between the margins.
    widthFrac: typeof width === "number" ? (width * (A4.width - margins.left - margins.right)) / A4.width : width,
    // The answer began on the first free line.
    gapLines: 0,
    keepWithAnswer: keepWithAnswer ?? false,
  };
}
