import { findWords, MATH_CHAR, resolveBidi } from "../layout/bidi";
import { locateBlocks } from "../layout/blocks";
import { extractMath } from "../layout/inlineMath";

/** Where an item of the page comes from in the text of an answer. The end is exclusive. */
export interface SourceItem {
  /** Without the question, as in "b3/w2/c0". */
  id: string;
  start: number;
  end: number;
}

/**
 * Every block, word, formula and character of a text, numbered the way the layout does. Parts of
 * formulas have no place of their own. `text` should not have any "\r\n".
 */
export function locateItems(text: string): SourceItem[] {
  return locateBlocks(text)
    .filter(({ block }) => block.kind !== "pagebreak")
    .flatMap(({ block, at }, i): SourceItem[] => {
      const id = `b${i}`;
      switch (block.kind) {
        case "display": {
          const end = displayEnd(text, at);
          return [{ id, start: at, end }, { id: `${id}/m0`, start: at, end }];
        }
        case "paragraph": {
          const places = rawPlaces(text, at, block.text);
          return [{ id, start: at, end: places.at(-1)! }, ...locateWords(block.text, `${id}/w`, places)];
        }
        case "section": {
          const { label } = block;
          const line = block.text === "" ? label : `${label} ${block.text}`;
          const places = rawPlaces(text, at, line);
          return [
            { id, start: at, end: places.at(-1)! },
            ...locateWords(label, `${id}/L`, places),
            ...locateWords(block.text, `${id}/w`, places.slice(label.length + 1)),
          ];
        }
        default:
          return [];
      }
    });
}

/** The end of the formula, with the full stop that is drawn beside it. */
function displayEnd(text: string, at: number): number {
  const end = text.indexOf("$$", at + 2) + 2;
  return end + (/^[^\S\n]*[.,;](?=[^\S\n]*(?:\n|$|\$\$))/.exec(text.slice(end))?.[0].length ?? 0);
}

/** The place in `text` of every character of a line whose white space was collapsed, and of its end. */
function rawPlaces(text: string, start: number, line: string): number[] {
  const places: number[] = [];
  let at = start;
  for (const char of line.split("")) {
    places.push(at++);
    if (char === " ") while (/\s/.test(text[at] ?? "")) at++;
  }
  return [...places, at];
}

function locateWords(source: string, prefix: string, places: readonly number[]): SourceItem[] {
  const { text, starts } = extractMath(source);
  const bidi = resolveBidi(text);
  // The bidi text has invisible marks that are not in the source.
  const origins: number[] = [];
  let next = 0;
  for (const char of bidi.text.split("")) origins.push(char === text[next] ? next++ : -1);

  return findWords(bidi).flatMap(({ start, end }, i) => {
    const id = `${prefix}${i}`;
    const parts: SourceItem[] = [];
    let offset = 0;
    for (const char of bidi.text.slice(start, end)) {
      const origin = origins[start + offset]!;
      if (origin >= 0 && !/[\p{Cf}\s]/u.test(char)) {
        parts.push({
          id: `${id}/${char === MATH_CHAR ? "m" : "c"}${offset}`,
          start: places[starts[origin]!]!,
          end: places[starts[origin + char.length]! - 1]! + 1,
        });
      }
      offset += char.length;
    }
    return parts.length === 0 ? [] : [{ id, start: parts[0]!.start, end: parts.at(-1)!.end }, ...parts];
  });
}
