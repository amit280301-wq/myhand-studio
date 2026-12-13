import { FIRST_IMAGE, FIRST_QUESTION, imageId } from "../layout/itemId";
import { DEFAULT_OPTIONS } from "../layout/options";
import { A4 } from "../types";
import type { Fields } from "../validate";
import { createQuestion } from "./questions";

/** The item id of the picture when a document had only one. */
const OLD_IMAGE_ID = "question";

const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Converts documents of older versions, so that they look the same on the page. Others are
 * returned as they are. The values are not checked here, only moved to their new places.
 */
export const upgradeDocument = (stored: Fields): Fields => severalImages(severalQuestions(stored));

/** Documents used to have one `text` and one `question` picture. They get one question with one `image`. */
function severalQuestions(stored: Fields): Fields {
  if (stored.questions !== undefined || (stored.text === undefined && stored.question === undefined)) return stored;
  const { text, question, edits, ...rest } = stored;
  const { images: _, ...empty } = createQuestion(FIRST_QUESTION);
  return {
    ...rest,
    questions: [{ ...empty, image: null, answer: text ?? "", ...(isFields(question) ? pictureFields(question, stored.page) : {}) }],
    edits: renameEdits(edits, (id) => `${FIRST_QUESTION}/${id === OLD_IMAGE_ID ? "image" : id}`),
  };
}

/** Questions used to have one `image` or null, with the item id "q1/image". */
function severalImages(stored: Fields): Fields {
  const { questions, edits } = stored;
  if (!Array.isArray(questions) || !questions.some(hasOneImage)) return stored;
  return {
    ...stored,
    questions: questions.map((question: unknown) => {
      if (!hasOneImage(question)) return question;
      const { image, ...rest } = question;
      return { ...rest, images: image === null || image === undefined ? [] : [isFields(image) ? { ...image, id: FIRST_IMAGE } : image] };
    }),
    edits: renameEdits(edits, (id) => id.replace(/^(q\d+)\/image$/, (_, question: string) => imageId(question, FIRST_IMAGE))),
  };
}

const hasOneImage = (question: unknown): question is Fields => isFields(question) && "image" in question && question.images === undefined;

const renameEdits = (edits: unknown, rename: (id: string) => string): unknown =>
  isFields(edits) ? Object.fromEntries(Object.entries(edits).map(([id, edit]) => [rename(id), edit])) : edits;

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
