import { PAGE_BREAK, PAGE_BREAK_LINE, locateBlocks } from "../layout/blocks";
import { itemKind, withinQuestion } from "../layout/itemId";
import type { ScenePage } from "../layout/scene";
import type { StudioDocument } from "./document";
import { isContinuation, questionWith, updateQuestion } from "./questions";

const unixLines = (text: string): string => text.replace(/\r\n?/g, "\n");

/** Adds an empty page after the last one. */
export function addBlankPage(text: string): string {
  const body = unixLines(text).trimEnd();
  return body === "" ? PAGE_BREAK : `${body}\n${PAGE_BREAK}`;
}

/** Starts a new page before block `index`, counted as in item ids. Unchanged if there is no such block. */
export function breakBefore(text: string, index: number): string {
  const source = unixLines(text);
  const at = locateBlocks(source).filter(({ block }) => block.kind !== "pagebreak")[index]?.at;
  if (at === undefined) return text;
  const lineStart = source.lastIndexOf("\n", at - 1) + 1;
  // In the middle of a line only after a formula that ends there.
  if (at > 0 && source.slice(lineStart, at).trim() !== "") return `${source.slice(0, at)}\n${PAGE_BREAK}\n${source.slice(at)}`;
  const start = at === 0 ? 0 : lineStart;
  return `${source.slice(0, start)}${PAGE_BREAK}\n${source.slice(start)}`;
}

/** Removes page break `index`, counted from 0. */
export function removeBreak(text: string, index: number): string {
  const source = unixLines(text);
  const match = [...source.matchAll(PAGE_BREAK_LINE)][index];
  return match ? source.slice(0, match.index) + source.slice(match.index + match[0].length) : text;
}

/** The page break whose removal deletes this page, or null if the page is not empty or the only one. */
export function breakOfEmptyPage(pages: readonly ScenePage[], index: number): number | null {
  const page = pages[index];
  if (!page || pages.length < 2 || page.items.some(({ id }) => itemKind(id) !== null)) return null;
  return page.startedBy ?? pages[index + 1]?.startedBy ?? null;
}

/** Adds an empty page at the end of the document. */
export function withBlankPage(document: StudioDocument): StudioDocument {
  const last = document.questions.at(-1)!;
  return updateQuestion(document, last.id, { answer: addBlankPage(last.answer) });
}

/** Starts a new page before the block that an item belongs to, or before the question of a picture. */
export function withBreakBefore(document: StudioDocument, item: string): StudioDocument {
  const question = questionWith(document, item);
  if (!question || isContinuation(document, item)) return document;
  if (itemKind(item) === "image") return updateQuestion(document, question.id, { startOnNewPage: true });
  const block = /^b(\d+)/.exec(withinQuestion(item))?.[1];
  return block === undefined ? document : updateQuestion(document, question.id, { answer: breakBefore(question.answer, Number(block)) });
}

/** Removes page break `index`, counted from 0 through all answers. */
export function withoutBreak(document: StudioDocument, index: number): StudioDocument {
  let left = index;
  for (const { id, answer } of document.questions) {
    const breaks = unixLines(answer).match(PAGE_BREAK_LINE)?.length ?? 0;
    if (left < breaks) return updateQuestion(document, id, { answer: removeBreak(answer, left) });
    left -= breaks;
  }
  return document;
}
