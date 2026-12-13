import { DEFAULT_OPTIONS, uniformVariation, type LayoutOptions, type Variation } from "../layout/options";
import type { Edits } from "../layout/edits";
import { FIRST_QUESTION } from "../layout/itemId";
import { layoutDocument } from "../layout/layout";
import type { HandwritingProfile } from "../handwriting/types";
import type { Scene } from "../layout/scene";
import { upgradeDocument } from "./migrate";
import { createQuestion, type Question } from "./questions";

/** Everything about the paper and the pen that the user sets. */
export type PageSettings = Pick<
  LayoutOptions,
  "background" | "backgroundImage" | "margins" | "glyphSize" | "linePitch" | "paragraphSpacing" | "sectionIndent" | "mathAlign" | "penWidth" | "ink" | "labelMark" | "pageNumbers"
>;

/** What the "create" and "studio" tabs edit together. */
export interface StudioDocument {
  /** In the order on the paper; at least one. */
  questions: Question[];
  page: PageSettings;
  seed: number;
  /** Multiplies every entry of `variation`. */
  amount: number;
  variation: Variation;
  /** Changes made by hand in the studio, to pictures and writing. */
  edits: Edits;
}

const { background, backgroundImage, margins, glyphSize, linePitch, paragraphSpacing, sectionIndent, mathAlign, penWidth, ink, labelMark, pageNumbers } =
  DEFAULT_OPTIONS;

export const DEFAULT_PAGE: PageSettings = {
  background, backgroundImage, margins, glyphSize, linePitch, paragraphSpacing, sectionIndent, mathAlign, penWidth, ink, labelMark, pageNumbers,
};

/** A document with one question, without a picture. */
export const createDocument = (answer = ""): StudioDocument => ({
  questions: [createQuestion(FIRST_QUESTION, answer)],
  page: DEFAULT_PAGE,
  seed: 7,
  amount: 1,
  variation: uniformVariation(1),
  edits: {},
});

/** A document as any version of the app may have saved it. */
export type StoredDocument = Partial<StudioDocument> | { text?: string; question?: object | null };

/** Converts old documents and fills in fields that did not exist yet when the document was saved. */
export function withDefaults(document: StoredDocument): StudioDocument {
  const base = createDocument();
  const stored = upgradeDocument({ ...document }) as Partial<StudioDocument>;
  return {
    ...base,
    ...stored,
    questions: stored.questions?.length ? stored.questions.map((question) => ({ ...createQuestion(question.id), ...question })) : base.questions,
    page: { ...base.page, ...stored.page },
    variation: { ...base.variation, ...stored.variation },
    edits: stored.edits ?? {},
  };
}

export function documentOptions({ page, seed, amount, variation: v, edits }: StudioDocument): Partial<LayoutOptions> {
  return {
    ...page,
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

/** The document on paper, in the given handwriting. */
export const layoutStudioDocument = (document: StudioDocument, profile: HandwritingProfile): Scene =>
  layoutDocument(document.questions, profile, documentOptions(document));
