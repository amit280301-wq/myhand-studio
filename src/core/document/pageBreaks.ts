import { PAGE_BREAK, PAGE_BREAK_LINE, locateBlocks } from "../layout/blocks";
import { itemKind } from "../layout/itemId";
import type { ScenePage } from "../layout/scene";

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
