import { MATH_CHAR, resolveBidi, type BidiText } from "./bidi";

/** A paragraph in which every formula is one `MATH_CHAR`; `formulas` has their sources in order. */
export interface Paragraph {
  bidi: BidiText;
  formulas: string[];
}

/** `$...$` with escapes inside. "$5 and $10" is not a formula: no digit may follow the end. */
const INLINE = /\$((?:\\[\s\S]|[^$\\])+)\$(?!\d)/y;

export function extractMath(source: string): { text: string; formulas: string[] } {
  const formulas: string[] = [];
  let text = "";
  for (let at = 0; at < source.length; ) {
    if (source.startsWith("\\$", at)) {
      text += "$";
      at += 2;
      continue;
    }
    INLINE.lastIndex = at;
    const match = INLINE.exec(source);
    if (match && !isHebrewProse(match[1]!)) {
      formulas.push(match[1]!);
      text += MATH_CHAR;
      at = INLINE.lastIndex;
      continue;
    }
    if (source[at] !== MATH_CHAR) text += source[at];
    at++;
  }
  return { text, formulas };
}

/** Hebrew outside `\text{...}` means that the dollar signs are just dollar signs. */
const isHebrewProse = (formula: string): boolean => /[\u0590-\u05ff]/.test(formula.replace(/\\(?:text\w*|mbox)\s*\{[^{}]*\}/g, ""));

export function parseParagraph(source: string): Paragraph {
  const { text, formulas } = extractMath(source);
  return { bidi: resolveBidi(text), formulas };
}
