import { findWords, MATH_CHAR } from "../layout/bidi";
import { parseBlocks, type Block } from "../layout/blocks";
import type { Edits, ItemEdit } from "../layout/edits";
import { parseParagraph } from "../layout/inlineMath";
import { isWithin, itemKind, withinQuestion } from "../layout/itemId";

/** The edits after the answer of one question has changed. Other questions and the pictures are not affected. */
export function rebaseAnswer(edits: Edits, question: string, before: string, after: string): Edits {
  const own = (id: string): boolean => isWithin(id, question) && itemKind(id) !== "image";
  const entries = Object.entries(edits);
  const writing = Object.fromEntries(entries.filter(([id]) => own(id)).map(([id, edit]) => [withinQuestion(id), edit]));
  return {
    ...Object.fromEntries(entries.filter(([id]) => !own(id))),
    ...Object.fromEntries(Object.entries(rebaseEdits(writing, before, after)).map(([id, edit]) => [`${question}/${id}`, edit])),
  };
}

/** A word, or a formula on its own lines, with the ids of its parts. */
interface Word {
  id: string;
  block: number;
  text: string;
  tokens: { id: string; text: string }[];
}

/** Moves the edits of one text to the ids that their items have in the new text. Edits of removed text are dropped. */
export function rebaseEdits(edits: Edits, before: string, after: string): Edits {
  if (before === after || Object.keys(edits).length === 0) return edits;
  const ids = matchIds(before, after);
  const result: Record<string, ItemEdit> = {};
  for (const [id, edit] of Object.entries(edits)) {
    const next = newId(id, ids);
    if (next !== null) result[next] = { ...result[next], ...edit };
  }
  return result;
}

interface Match {
  id: string;
  /** Whether everything inside is the same too. */
  same: boolean;
}

/** Finds the item itself, or the innermost unchanged item around it. */
function newId(id: string, ids: ReadonlyMap<string, Match>): string | null {
  const own = ids.get(id);
  if (own) return own.id;
  for (let end = id.lastIndexOf("/"); end > 0; end = id.lastIndexOf("/", end - 1)) {
    const around = ids.get(id.slice(0, end));
    if (around) return around.same ? around.id + id.slice(end) : null;
  }
  return null;
}

function matchIds(before: string, after: string): Map<string, Match> {
  const ids = new Map<string, Match>();
  const [old, now] = [before, after].map((text) => parseBlocks(text).filter(({ kind }) => kind !== "pagebreak")) as [Block[], Block[]];
  const [oldKeys, newKeys] = [old, now].map((blocks) => blocks.map((block) => JSON.stringify(block))) as [string[], string[]];
  const blocks = align(oldKeys, newKeys);
  blocks.forEach((to, i) => {
    if (to !== null) ids.set(`b${i}`, { id: `b${to}`, same: oldKeys[i] === newKeys[to] });
  });

  // Inside the changed blocks, words find each other even when a block was split or joined.
  const unchanged = new Set([...ids.values()].filter(({ same }) => same).map(({ id }) => id));
  const oldWords = old.flatMap((block, i) => (ids.get(`b${i}`)?.same ? [] : wordsOf(block, i)));
  const newWords = now.flatMap((block, i) => (unchanged.has(`b${i}`) ? [] : wordsOf(block, i)));
  align(oldWords.map(({ text }) => text), newWords.map(({ text }) => text)).forEach((to, i) => {
    if (to === null) return;
    const [word, next] = [oldWords[i]!, newWords[to]!];
    ids.set(word.id, { id: next.id, same: word.text === next.text });
    if (!ids.has(`b${word.block}`)) ids.set(`b${word.block}`, { id: `b${next.block}`, same: false });
    align(word.tokens.map(({ text }) => text), next.tokens.map(({ text }) => text)).forEach((match, k) => {
      if (match === null) return;
      const [token, other] = [word.tokens[k]!, next.tokens[match]!];
      ids.set(token.id, { id: other.id, same: token.text === other.text });
    });
  });
  return ids;
}

function wordsOf(block: Block, index: number): Word[] {
  const id = `b${index}`;
  switch (block.kind) {
    case "display": return [{ id: `${id}/m0`, block: index, text: `$$${block.source}`, tokens: [] }];
    case "paragraph": return split(block.text, `${id}/w`, index);
    case "section": return [...split(block.label, `${id}/L`, index), ...split(block.text, `${id}/w`, index)];
    default: return [];
  }
}

/** Numbers words and characters the way the layout does. */
function split(source: string, prefix: string, block: number): Word[] {
  const { bidi, formulas } = parseParagraph(source);
  let formula = 0;
  return findWords(bidi).map(({ start, end }, i) => {
    const id = `${prefix}${i}`;
    const tokens: Word["tokens"] = [];
    let offset = 0;
    for (const char of bidi.text.slice(start, end)) {
      if (char === MATH_CHAR) tokens.push({ id: `${id}/m${offset}`, text: `$${formulas[formula++]}` });
      else if (!/[\p{Cf}\s]/u.test(char)) tokens.push({ id: `${id}/c${offset}`, text: char });
      offset += char.length;
    }
    return { id, block, text: tokens.map(({ text }) => text).join(" "), tokens };
  });
}

/**
 * The place in `after` of every entry of `before`: equal ones at both ends, and what is
 * between them one to one if their number did not change. O(n).
 */
function align(before: readonly string[], after: readonly string[]): (number | null)[] {
  const most = Math.min(before.length, after.length);
  let head = 0;
  while (head < most && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < most - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  const shift = after.length - before.length;
  return before.map((_, i) => {
    if (i < head) return i;
    if (i >= before.length - tail) return i + shift;
    return shift === 0 ? i : null;
  });
}
