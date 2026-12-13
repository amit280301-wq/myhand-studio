import { DEFAULT_OPTIONS, uniformVariation, type LayoutOptions, type Variation } from "../layout/options";
import { resetEdits, type Edits } from "../layout/edits";
import { QUESTION_ID } from "../layout/itemId";
import type { ImageAsset } from "../layout/scene";
import { FULL_CROP, type Crop } from "./crop";

/** Everything about the paper and the pen that the user sets. */
export type PageSettings = Pick<
  LayoutOptions,
  "background" | "backgroundImage" | "margins" | "glyphSize" | "linePitch" | "paragraphSpacing" | "sectionIndent" | "mathAlign" | "penWidth" | "ink" | "labelMark" | "pageNumbers"
>;

export interface Question {
  /** The picture as uploaded, so that the crop can be changed later. */
  source: ImageAsset;
  crop: Crop;
  /** The cropped picture. Only this reaches the scene and the exported files. */
  image: ImageAsset;
  /** Share of the writing width, 0..1. */
  width: number;
  /** See `QuestionOptions`. */
  keepWithAnswer: boolean;
}

/** What the "create" and "studio" tabs edit together. */
export interface StudioDocument {
  text: string;
  question: Question | null;
  page: PageSettings;
  seed: number;
  /** Multiplies every entry of `variation`. */
  amount: number;
  variation: Variation;
  /** Changes made by hand in the studio. */
  edits: Edits;
}

const { background, backgroundImage, margins, glyphSize, linePitch, paragraphSpacing, sectionIndent, mathAlign, penWidth, ink, labelMark, pageNumbers } =
  DEFAULT_OPTIONS;

export const DEFAULT_PAGE: PageSettings = {
  background, backgroundImage, margins, glyphSize, linePitch, paragraphSpacing, sectionIndent, mathAlign, penWidth, ink, labelMark, pageNumbers,
};

export const createDocument = (text: string): StudioDocument => ({
  text,
  question: null,
  page: DEFAULT_PAGE,
  seed: 7,
  amount: 1,
  variation: uniformVariation(1),
  edits: {},
});

/** Fills in fields that did not exist yet when the document was saved. */
export function withDefaults(stored: Partial<StudioDocument>): StudioDocument {
  const base = createDocument("");
  return {
    ...base,
    ...stored,
    question: stored.question ? { ...stored.question, keepWithAnswer: stored.question.keepWithAnswer ?? false } : null,
    page: { ...base.page, ...stored.page },
    variation: { ...base.variation, ...stored.variation },
  };
}

export const createQuestion = (source: ImageAsset): Question => ({ source, crop: FULL_CROP, image: source, width: 1, keepWithAnswer: true });

/** A new picture does not take over the place and size of the old one. */
export const withQuestion = (document: StudioDocument, question: Question | null): StudioDocument => ({
  ...document,
  question,
  edits: question?.source === document.question?.source ? document.edits : resetEdits(document.edits, QUESTION_ID),
});

export function documentOptions({ page, question, seed, amount, variation: v, edits }: StudioDocument): Partial<LayoutOptions> {
  return {
    ...page,
    question: question && { image: question.image, width: question.width, keepWithAnswer: question.keepWithAnswer },
    seed,
    edits,
    variation: {
      size: v.size * amount,
      slant: v.slant * amount,
      baseline: v.baseline * amount,
      spacing: v.spacing * amount,
      strokeWidth: v.strokeWidth * amount,
      ink: v.ink * amount,
    },
  };
}
