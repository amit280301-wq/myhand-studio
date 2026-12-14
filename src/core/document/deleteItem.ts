import type { Edits, ItemEdit } from "../layout/edits";
import { isWithin, itemKind, withinQuestion } from "../layout/itemId";
import type { StudioDocument } from "./document";
import { questionWith, removeImage } from "./questions";
import { locateItems, type SourceItem } from "./sourceItems";

/** Replaces `start` to `end` (exclusive) of a text. */
interface Cut {
  start: number;
  end: number;
  insert: string;
}

/**
 * Deletes a word, formula, character, paragraph or screenshot. Edits stay with the items they were
 * made on. Returns the same document if there is no such item, or if it is only a part of a formula.
 */
export function deleteItem(document: StudioDocument, itemId: string): StudioDocument {
  const question = questionWith(document, itemId);
  if (!question) return document;
  const id = withinQuestion(itemId);
  if (itemKind(itemId) === "image") {
    return question.images.some((image) => image.id === id) ? removeImage(document, question.id, id) : document;
  }
  const text = question.answer.replace(/\r\n?/g, "\n");
  const items = locateItems(text);
  const range = rangeOf(text, items, id);
  if (!range) return document;
  const cut = widen(text, range, itemKind(id) === "math" && /^b\d+\/m/.test(id));
  const answer = text.slice(0, cut.start) + cut.insert + text.slice(cut.end);
  return {
    ...document,
    questions: document.questions.map((other) => (other === question ? { ...question, answer } : other)),
    edits: moveEdits(document.edits, question.id, id, items, locateItems(answer), cut),
  };
}

type Range = Pick<SourceItem, "start" | "end">;

function rangeOf(text: string, items: readonly SourceItem[], id: string): Range | null {
  const item = items.find((other) => other.id === id);
  if (!item) return null;
  if (itemKind(id) === "word") return withoutPunctuation(text, items, item);
  const word = items.find((other) => itemKind(other.id) === "word" && isWithin(id, other.id));
  if (itemKind(id) !== "math" || !word) return item;
  // A formula with nothing but punctuation around it is a word.
  const around = text.slice(word.start, item.start) + text.slice(item.end, word.end);
  return /^[([{]*[)\]}.,;:!?]*$/.test(around) ? withoutPunctuation(text, items, word) : item;
}

/**
 * What goes when a word is deleted. The end of a sentence or of brackets moves to the word before,
 * and the start of brackets to the word after: "(one two)." becomes "(one)." or "(two).".
 */
function withoutPunctuation(text: string, items: readonly SourceItem[], word: SourceItem): Range {
  const [, prefix, index] = /^(.*\D)(\d+)$/.exec(word.id)!;
  const neighbour = (by: number): SourceItem | undefined => items.find(({ id }) => id === `${prefix}${Number(index) + by}`);
  const [before, after] = [neighbour(-1), neighbour(1)];
  const parts = items.filter(({ id }) => id !== word.id && isWithin(id, word.id));
  // Formulas count as one letter: their brackets are their own.
  const visible = parts.map(({ id, start }) => (itemKind(id) === "math" ? "x" : text[start]!)).join("");
  if (/^[([{.,;:!?)\]}]*$/.test(visible)) return word;

  const opening = /[)\]}]/.test(visible) ? 0 : /^[([{]*/.exec(visible)![0].length;
  if (opening > 0) return after ? { start: parts[opening]!.start, end: after.start } : word;
  if (!before) return word;
  const closing = /[([{]/.test(visible) ? "" : /[)\]}][)\]}.,;:!?]*$/.exec(visible)?.[0];
  const ended = /[.,;:!?]/.test(text[before.end - 1]!);
  const kept = closing || (ended ? "" : /[.,;:!?]*$/.exec(visible)![0]);
  return kept === "" ? word : { start: before.end, end: parts[parts.length - kept.length]!.start };
}

/** Takes along one of the spaces around the range, or its whole line if nothing else is on it. */
function widen(text: string, { start, end }: Range, display: boolean): Cut {
  const lineStart = text.slice(0, start).lastIndexOf("\n") + 1;
  const nextLine = text.indexOf("\n", end);
  const lineEnd = nextLine < 0 ? text.length : nextLine;
  const before = text.slice(lineStart, start);
  const after = text.slice(end, lineEnd);
  const [first, last] = [before.trim() === "", after.trim() === ""];
  if (first && last) {
    // Of the last line, the line end before it.
    return nextLine < 0 ? { start: Math.max(0, lineStart - 1), end: lineEnd, insert: "" } : { start: lineStart, end: lineEnd + 1, insert: "" };
  }
  const left = start - (before.length - before.trimEnd().length);
  const right = end + (after.length - after.trimStart().length);
  // What was above and below a formula on its own lines does not become one paragraph.
  if (display && !first && !last) return { start: left, end: right, insert: "\n" };
  if (last) return { start: left, end: lineEnd, insert: "" };
  return { start, end: first || left < start ? right : end, insert: "" };
}

/** Gives the edits of one answer the ids that their items have after the cut. Those of the deleted item are dropped. */
function moveEdits(edits: Edits, question: string, deleted: string, before: readonly SourceItem[], after: readonly SourceItem[], cut: Cut): Edits {
  const places = new Map(before.map((item) => [item.id, item]));
  const newId = (id: string): string | null => {
    const item = places.get(id);
    if (!item) {
      // A part of a formula, which has not changed.
      const end = id.lastIndexOf("/");
      const around = itemKind(id) === "glyph" && itemKind(id.slice(0, end)) === "math" ? newId(id.slice(0, end)) : null;
      return around && around + id.slice(end);
    }
    const inCut = item.start >= cut.start && item.start < cut.end;
    if (inCut && cut.end >= item.end) return null;
    const first = inCut ? cut.end : item.start;
    const at = first < cut.start ? first : first - (cut.end - cut.start) + cut.insert.length;
    const kind = itemKind(id);
    return after.find((other) => itemKind(other.id) === kind && other.start <= at && at < other.end)?.id ?? null;
  };
  const result: Record<string, ItemEdit> = {};
  for (const [key, edit] of Object.entries(edits)) {
    if (!isWithin(key, question) || itemKind(key) === "image") {
      result[key] = edit;
      continue;
    }
    const id = withinQuestion(key);
    const next = isWithin(id, deleted) ? null : newId(id);
    if (next !== null) result[`${question}/${next}`] = { ...edit, ...result[`${question}/${next}`] };
  }
  return result;
}
