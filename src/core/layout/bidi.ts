import bidiFactory, { type EmbeddingLevels } from "bidi-js";

const bidi = bidiFactory();

const LRI = "⁦";
const PDI = "⁩";
const NON_HEBREW_RUN = /[^֐-׿]+/g;
const OPERATOR = /[=<>≤≥≠≈≡+×÷·*/~∼^→←⇒⇔∈∉⊂⊆∪∩−]|\s-\s/;
const CLOSERS: Readonly<Record<string, string>> = { ")": "(", "]": "[", "}": "{" };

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
    if (!OPERATOR.test(formula) || !/[\p{L}\p{N}]/u.test(formula)) return run;
    return run.slice(0, start) + LRI + formula + PDI + run.slice(end);
  });
}

/** Leaves out surrounding spaces, sentence punctuation and brackets opened or closed elsewhere. */
function formulaBounds(run: string, afterHebrew: boolean): [start: number, end: number] {
  const unmatched = unmatchedBrackets(run);
  let start = 0;
  let end = run.length;
  // "ב-5 + 3": a hyphen attached to Hebrew is not a minus sign.
  if (afterHebrew && /[-־]/.test(run[0]!)) start++;
  while (start < end && (/[\s.,;:!?"']/.test(run[start]!) || unmatched.has(start))) start++;
  while (end > start && (/[\s.,;:!?"']/.test(run[end - 1]!) || unmatched.has(end - 1))) end--;
  // Brackets around the whole formula belong to the Hebrew sentence. Inside the isolate,
  // the opening one would land at the wrong end of the line when the formula wraps.
  while (end - start > 2 && "([{".includes(run[start]!) && closesAt(run, start) === end - 1) {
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

export function resolveBidi(paragraph: string): BidiText {
  const text = isolateFormulas(paragraph);
  return { text, levels: bidi.getEmbeddingLevels(text, "rtl") };
}

/** The mirror image of `char` (e.g. of a bracket) if it is in right-to-left text. */
export function mirroredAt({ levels }: BidiText, index: number, char: string): string | null {
  return levels.levels[index]! % 2 === 1 ? bidi.getMirroredCharacter(char) : null;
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
