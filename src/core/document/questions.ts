import { resetEdits } from "../layout/edits";
import { FIRST_QUESTION, imageId, isWithin, questionOf } from "../layout/itemId";
import type { QuestionLayout } from "../layout/options";
import type { ImageAsset } from "../layout/scene";
import { FULL_CROP, type Crop } from "./crop";
import type { StudioDocument } from "./document";
import { rebaseAnswer } from "./rebase";

/** The picture of a question. */
export interface QuestionImage {
  /** The picture as uploaded, or the whole page of the PDF, so that the crop can be changed later. */
  source: ImageAsset;
  crop: Crop;
  /** The part that is shown. Only this reaches the scene and the exported files. */
  cropped: ImageAsset;
  /** Page number in the PDF it was cut from. */
  sourcePage?: number;
}

/** A question and its answer: Hebrew or English text with LaTeX. */
export interface Question extends QuestionLayout {
  image: QuestionImage | null;
}

export const createQuestion = (id: string, answer = ""): Question => ({
  id,
  image: null,
  widthFrac: 0.65,
  align: "center",
  gapLines: 1.2,
  startOnNewPage: false,
  keepWithAnswer: true,
  answer,
});

export const questionImage = (source: ImageAsset): QuestionImage => ({ source, crop: FULL_CROP, cropped: source });

/** Whether there is nothing in the question yet. */
export const isBlank = ({ image, answer }: Question): boolean => !image && answer.trim() === "";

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
  const from = document.questions.findIndex((question) => question.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= document.questions.length) return document;
  const questions = [...document.questions];
  questions.splice(to, 0, ...questions.splice(from, 1));
  return { ...document, questions };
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
  if (after.image?.source !== before.image?.source) edits = resetEdits(edits, imageId(id));
  return { ...document, questions: document.questions.map((question) => (question === before ? after : question)), edits };
}

/** The question that an item belongs to. */
export const questionWith = ({ questions }: StudioDocument, itemId: string): Question | undefined =>
  questions.find(({ id }) => isWithin(itemId, id));
