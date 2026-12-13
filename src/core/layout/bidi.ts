import bidiFactory, { type EmbeddingLevels } from "bidi-js";
import type { Direction } from "../handwriting/orientation";

const bidi = bidiFactory();

const LRI = "⁦";
const PDI = "⁩";
const NON_HEBREW_RUN = /[^֐-׿]+/g;
const OPERATOR = /[=<>≤≥≠≈≡+×÷·*/~∼^→←⇒⇔∈∉⊂⊆∪∩−]|\s-\s/;
/** A pair such as "(5, 7)" reads from left to right even without an operator. */
const TUPLE = /^[^\p{L}]*[(\[{][^()\[\]{}]*,[^()\[\]{}]*[)\]}]/u;
const CLOSERS: Readonly<Record<string, string>> = { ")": "(", "]": "[", "}": "{" };

/** Stands for a `$...$` formula: one neutral character, so that the text around it decides its place. */
export const MATH_CHAR = "\uFFFC";

/** One paragraph with its right-to-left base direction resolved. */
export interface BidiText {
  /** The input plus invisible isolate marks around formulas. */
  text: string;
  levels: EmbeddingLevels;
}

/**
 * Plain Unicode bidi shows "3 + 4 = 7" inside Hebrew as "7 = 4 + 3", because digits
 * have no strong direction. Formulas are therefore isolated as left-to-right.
 */
export function isolateFormulas(text: string): string {
  // An English sentence keeps its own direction, so that its full stop stays at its end.
  if (!/[\u0590-\u05ff]/.test(text) && /\p{L}/u.test(text)) return LRI + text + PDI;
  return text.replace(NON_HEBREW_RUN, (run, offset: number) => {
    const [start, end] = formulaBounds(run, offset > 0);
    const formula = run.slice(start, end);
    if (!(OPERATOR.test(formula) || TUPLE.test(run)) || !/[\p{L}\p{N}\uFFFC]/u.test(formula)) return isolateAsides(run);
    return run.slice(0, start) + LRI + formula + PDI + run.slice(end);
  });
}

/**
 * An English phrase in brackets, as in "משפט (Central Limit Theorem)", is isolated together with them.
 * On their own they would be Hebrew, and when the phrase wraps, the second line would read "(Theorem".
 */
function isolateAsides(run: string): string {
  let result = "";
  for (let i = 0; i < run.length; i++) {
    const end = "([{".includes(run[i]!) ? closesAt(run, i) : -1;
    // After an English word outside brackets, they belong to its left-to-right text anyway.
    if (/\p{L}/u.test(run[i]!)) return result + run.slice(i);
    if (end > 0 && isProse(run.slice(i + 1, end))) {
      result += LRI + run.slice(i, end + 1) + PDI;
      i = end;
    } else result += run[i];
  }
  return result;
}

/** Text that may be broken between its words, unlike an expression. */
const isProse = (text: string): boolean => /\S\s+\S/.test(text) && text.split(/\s+/).some((token) => !isAlgebraic(token));

/** Leaves out surrounding spaces, sentence punctuation and brackets opened or closed elsewhere. */
function formulaBounds(run: string, afterHebrew: boolean): [start: number, end: number] {
  const unmatched = unmatchedBrackets(run);
  let start = 0;
  let end = run.length;
  // "ב-5 + 3": a hyphen attached to Hebrew is not a minus sign.
  if (afterHebrew && /[-־]/.test(run[0]!)) start++;
  while (start < end && (/[\s.,;:!?"']/.test(run[start]!) || unmatched.has(start))) start++;
  while (end > start && (/[\s.,;:!?"']/.test(run[end - 1]!) || unmatched.has(end - 1))) end--;
  // Brackets around the whole formula belong to the Hebrew sentence, unless there are words
  // inside: then it can wrap, and each bracket has to stay with its end of the phrase.
  while (end - start > 2 && "([{".includes(run[start]!) && closesAt(run, start) === end - 1 && !isProse(run.slice(start + 1, end - 1))) {
    start++;
    end--;
  }
  return [start, end];
}

/** Index of the bracket that closes the one at `start`, or -1. */
function closesAt(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if ("([{".includes(text[i]!)) depth++;
    else if (text[i]! in CLOSERS && --depth === 0) return i;
  }
  return -1;
}

function unmatchedBrackets(text: string): Set<number> {
  const unmatched = new Set<number>();
  const open: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if ("([{".includes(char)) open.push(i);
    const opener = CLOSERS[char];
    if (opener === undefined) continue;
    if (open.length > 0 && text[open.at(-1)!] === opener) open.pop();
    else unmatched.add(i);
  }
  open.forEach((i) => unmatched.add(i));
  return unmatched;
}

/** Words of two or more letters that are part of a formula. Others are prose, unless a bracket follows. */
const FUNCTION_NAMES = /^(?:log|ln|exp|sin|cos|tan|cot|max|min|lim|sup|inf|mod|det|arg|Var|Cov|Pr|Bin|Exp|Geo|Poi|Ber)$/;
const SHORT_WORDS = /^(?:is|of|to|in|if|or|we|by|at|as|an|on|so|be|it|no|do|he|us|up|my|me|go|and)$/i;

/** Whether a piece of text without spaces can be part of an algebraic expression. */
function isAlgebraic(token: string): boolean {
  return [...token.matchAll(/\p{L}{2,}/gu)].every(({ 0: word, index }) => {
    if (token[index + word.length] === "(" || FUNCTION_NAMES.test(word)) return true;
    return word.length === 2 && !SHORT_WORDS.test(word);
  });
}

/** Half-open ranges of `text` that must not be broken: the expressions inside its isolates. */
function atomicRanges(text: string): [start: number, end: number][] {
  const ranges: [number, number][] = [];
  for (const isolate of text.matchAll(/\u2066([^\u2066\u2069]*)\u2069/g)) {
    let start = -1;
    let end = -1;
    const flush = (): void => {
      if (start >= 0 && isExpression(text.slice(start, end))) ranges.push([start, end]);
      start = -1;
    };
    for (const { 0: token, index } of isolate[1]!.matchAll(/\S+/g)) {
      if (!isAlgebraic(token)) {
        flush();
        continue;
      }
      const at = isolate.index + 1 + index;
      if (start < 0) start = at;
      end = at + token.length;
      if (/[.?!]$/.test(token)) flush(); // the end of a sentence
    }
    flush();
  }
  return ranges;
}

const isExpression = (text: string): boolean => /\s/.test(text) && (OPERATOR.test(text) || text.includes(","));

/** The parts of the text that stay together on a line: words, and whole expressions with what touches them. */
export function findWords({ text }: BidiText): { start: number; end: number }[] {
  const joined = text.split("");
  for (const [start, end] of atomicRanges(text)) joined.fill("x", start, end);
  return [...joined.join("").matchAll(/\S+/g)].map(({ 0: word, index }) => ({ start: index, end: index + word.length }));
}

export function resolveBidi(paragraph: string): BidiText {
  const text = isolateFormulas(paragraph);
  return { text, levels: bidi.getEmbeddingLevels(text, "rtl") };
}

/** The direction of the text that the character at `index` belongs to. */
export const directionAt = ({ levels }: BidiText, index: number): Direction => (levels.levels[index]! % 2 === 1 ? "rtl" : "ltr");

/** The mirror image of `char` (e.g. of a bracket) if it is in right-to-left text. */
export function mirroredAt(bidiText: BidiText, index: number, char: string): string | null {
  return directionAt(bidiText, index) === "rtl" ? bidi.getMirroredCharacter(char) : null;
}

/** Indices of one line, `start` to `end` (exclusive), from left to right on the page. */
export function visualOrder({ text, levels }: BidiText, start: number, end: number): number[] {
  return bidi.getReorderedIndices(text, levels, start, end - 1).slice(start, end);
}

/** What a reader sees from left to right. */
export function visualString(paragraph: string): string {
  const resolved = resolveBidi(paragraph);
  return visualOrder(resolved, 0, resolved.text.length)
    .map((i) => mirroredAt(resolved, i, resolved.text[i]!) ?? resolved.text[i]!)
    .filter((char) => char !== LRI && char !== PDI)
    .join("");
}
