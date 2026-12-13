/**
 * Scene items have ids that say where they come from, so that edits find them again after
 * every layout: "q1/b3/w2/c0" is a character of word 2 in block 3 of question q1's answer, and "q1/i2" is
 * screenshot i2 of that question. Page breaks are not counted as blocks. Text without questions has no "q1/".
 *
 * q = question, i = screenshot, b = block, L = word of a section label, w = word, m = formula, c = character, p = part of a formula.
 * Anything else, such as a marker stroke or a page number, cannot be selected.
 */
export const imageId = (question: string, image: string): string => `${question}/${image}`;

/** The only picture of a question from before there could be several. */
export const FIRST_IMAGE = "i1";

/** The question that old documents, which had only one, were turned into. */
export const FIRST_QUESTION = "q1";

/** The question an item belongs to. */
export const questionOf = (id: string): string | null => /^(q\d+)\//.exec(id)?.[1] ?? null;

/** The id without its question. */
export const withinQuestion = (id: string): string => id.replace(/^q\d+\//, "");

/** Names the random stream of an item. The first question has none of its own, so old documents keep their writing. */
export const randomKey = (id: string): string => (questionOf(id) === FIRST_QUESTION ? withinQuestion(id) : id);

export type ItemKind = "image" | "paragraph" | "word" | "math" | "glyph";

const KINDS: Readonly<Record<string, ItemKind>> = { i: "image", b: "paragraph", L: "word", w: "word", m: "math", c: "glyph", p: "glyph" };
const EDITABLE = /^(?:q\d+\/i\d+|(?:q\d+\/)?b\d+(?:\/[Lw]\d+)?(?:\/c\d+|(?:\/m\d+(?:\/p\d+)?))?)$/;

export const isEditableId = (id: string): boolean => EDITABLE.test(id);

export function itemKind(id: string): ItemKind | null {
  return isEditableId(id) ? KINDS[id[id.lastIndexOf("/") + 1]!]! : null;
}

export const isWithin = (id: string, ancestor: string): boolean => id === ancestor || id.startsWith(`${ancestor}/`);

/** The id and everything that contains it, outermost first. */
export function lineage(id: string): string[] {
  const parts = id.split("/");
  return parts.map((_, i) => parts.slice(0, i + 1).join("/"));
}

/** Whether this is the "א." of a section. */
export const isLabel = (id: string): boolean => /^(?:q\d+\/)?b\d+\/L\d+$/.test(id);

/** What can be selected at an item, outermost first. A formula on its own lines is its whole block. */
export function selectableLevels(id: string): string[] {
  const levels = lineage(id).filter((level) => itemKind(level) !== null);
  return levels[1] && itemKind(levels[1]) === "math" ? levels.slice(1) : levels;
}

/** What a click on an item selects: the formula, or else the word. */
export function defaultTarget(id: string): string {
  const levels = selectableLevels(id);
  return levels.find((level) => itemKind(level) === "math") ?? levels.find((level) => itemKind(level) === "word") ?? id;
}
