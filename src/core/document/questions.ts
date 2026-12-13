import { resetEdits } from "../layout/edits";
import { FIRST_QUESTION, imageId, isWithin, itemKind, questionOf, withinQuestion } from "../layout/itemId";
import type { PictureLayout, QuestionLayout } from "../layout/options";
import type { ImageAsset } from "../layout/scene";
import { FULL_CROP, type Crop } from "./crop";
import type { StudioDocument } from "./document";
import { rebaseAnswer } from "./rebase";

/** A screenshot of a question, or of a part of it. */
export interface QuestionImage extends PictureLayout {
  /** The picture as uploaded, or the whole page of the PDF, so that the crop can be changed later. */
  source: ImageAsset;
  crop: Crop;
  /** Page number in the PDF it was cut from. */
  sourcePage?: number;
}

/** A screenshot that is not in a question yet. */
export type Screenshot = Omit<QuestionImage, "id">;

/** A question and its answer: Hebrew or English text with LaTeX. */
export interface Question extends QuestionLayout {
  /** In the order on the paper; a question that goes on over a page break needs more than one. */
  images: QuestionImage[];
}

export const createQuestion = (id: string, answer = ""): Question => ({
  id,
  images: [],
  widthFrac: 0.65,
  align: "center",
  gapLines: 1.2,
  startOnNewPage: false,
  keepWithAnswer: true,
  answer,
});

export const screenshot = (source: ImageAsset): Screenshot => ({ source, crop: FULL_CROP, cropped: source });

/** Whether there is nothing in the question yet. */
export const isBlank = ({ images, answer }: Question): boolean => images.length === 0 && answer.trim() === "";

const numberOf = (id: string): number => Number(id.slice(1));

/** Adds an empty question at the end. */
export function addQuestion(document: StudioDocument): StudioDocument {
  const last = Math.max(0, ...document.questions.map(({ id }) => numberOf(id)));
  return { ...document, questions: [...document.questions, createQuestion(`q${last + 1}`)] };
}

/** Deletes a question with its edits. A document always has at least one question. */
export function removeQuestion(document: StudioDocument, id: string): StudioDocument {
  const rest = document.questions.filter((question) => question.id !== id);
  const edits = Object.fromEntries(Object.entries(document.edits).filter(([key]) => questionOf(key) !== id));
  return { ...document, questions: rest.length > 0 ? rest : [createQuestion(FIRST_QUESTION)], edits };
}

/** Moves a question `by` places down the document, or up if negative. Its edits stay with it. */
export function moveQuestion(document: StudioDocument, id: string, by: number): StudioDocument {
  const questions = movedBy(document.questions, id, by);
  return questions ? { ...document, questions } : document;
}

/** The list with one entry `by` places further on, or null if that is outside the list. */
function movedBy<T extends { id: string }>(list: readonly T[], id: string, by: number): T[] | null {
  const from = list.findIndex((item) => item.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= list.length) return null;
  const moved = [...list];
  moved.splice(to, 0, ...moved.splice(from, 1));
  return moved;
}

/**
 * Changes a question. Edits made in the studio stay with the words they were made on, and
 * a picture from another source does not take over the place and size of the old one.
 */
export function updateQuestion(document: StudioDocument, id: string, change: Partial<Omit<Question, "id">>): StudioDocument {
  const before = document.questions.find((question) => question.id === id);
  if (!before) return document;
  const after: Question = { ...before, ...change };
  let { edits } = document;
  if (after.answer !== before.answer) edits = rebaseAnswer(edits, id, before.answer, after.answer);
  const sourceIn = ({ images }: Question, image: string): ImageAsset | undefined => images.find((other) => other.id === image)?.source;
  for (const image of new Set([...before.images, ...after.images].map((other) => other.id))) {
    if (sourceIn(before, image) !== sourceIn(after, image)) edits = resetEdits(edits, imageId(id, image));
  }
  return { ...document, questions: document.questions.map((question) => (question === before ? after : question)), edits };
}

function updateImages(document: StudioDocument, question: string, change: (images: QuestionImage[]) => QuestionImage[] | null): StudioDocument {
  const before = document.questions.find(({ id }) => id === question);
  const images = before && change(before.images);
  return images ? updateQuestion(document, question, { images }) : document;
}

/** Adds a screenshot under the others of a question. */
export const appendImage = (document: StudioDocument, question: string, added: Screenshot): StudioDocument =>
  updateImages(document, question, (images) => [...images, { ...added, id: `i${Math.max(0, ...images.map(({ id }) => numberOf(id))) + 1}` }]);

/** Deletes a screenshot with its edits. */
export const removeImage = (document: StudioDocument, question: string, image: string): StudioDocument =>
  updateImages(document, question, (images) => images.filter(({ id }) => id !== image));

/** Moves a screenshot `by` places down within its question, or up if negative. Its edits stay with it. */
export const moveImage = (document: StudioDocument, question: string, image: string, by: number): StudioDocument =>
  updateImages(document, question, (images) => movedBy(images, image, by));

/** Puts another screenshot, or another crop of the same one, in the place of a screenshot. */
export const replaceImage = (document: StudioDocument, question: string, image: string, next: Screenshot): StudioDocument =>
  updateImages(document, question, (images) => images.map((old) => (old.id === image ? { ...next, id: image } : old)));

/** Whether an item is a screenshot that continues the one before it. */
export const isContinuation = (document: StudioDocument, itemId: string): boolean =>
  itemKind(itemId) === "image" && questionWith(document, itemId)?.images[0]?.id !== withinQuestion(itemId);

/** The question that an item belongs to. */
export const questionWith = ({ questions }: StudioDocument, itemId: string): Question | undefined =>
  questions.find(({ id }) => isWithin(itemId, id));
