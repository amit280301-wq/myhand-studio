export type Block =
  | { kind: "paragraph"; text: string }
  | { kind: "section"; label: string; text: string }
  /** `$$...$$`: LaTeX on lines of its own. */
  | { kind: "display"; source: string }
  | { kind: "gap" }
  /** `\\newpage` on a line of its own. */
  | { kind: "pagebreak" };

/** Hebrew numerals 1-19 ("א.", "יב)"), or "1." / "12)", followed by a space or nothing else. */
const SECTION = /^((?:י[א-ט]|ט[וז]|[א-ת]|\d{1,2})[.)])(?:\s+(.*))?$/;

/** Display math may span lines, but not a blank one, so that an unclosed `$$` cannot swallow the page. */
const DISPLAY = /\$\$((?:(?!\n[ \t]*\n|\$\$)[\s\S])+)\$\$/g;
/** Marks the place of a display formula while the text is split into lines. */
const DISPLAY_MARK = "\uE000";

export const PAGE_BREAK = "\\newpage";
/** Takes the whole line with its line end. */
export const PAGE_BREAK_LINE = /^[ \t]*\\(?:newpage|pagebreak)[ \t]*(?:\n|$)/gm;

export interface LocatedBlock {
  block: Block;
  /** Where the block starts in the text. */
  at: number;
}

/** One block per line of text and per display formula; blank lines (however many) become one gap. */
export const parseBlocks = (text: string): Block[] => locateBlocks(text).map(({ block }) => block);

/** Positions count a line end as one character, so `text` should not have any "\r\n". */
export function locateBlocks(text: string): LocatedBlock[] {
  const source = text.replaceAll(DISPLAY_MARK, " ").replace(/\r\n?/g, "\n");
  const blocks: LocatedBlock[] = [];
  let start = 0;
  for (const { 0: line, index } of source.matchAll(PAGE_BREAK_LINE)) {
    // Without the line end before the break, which is not a blank line.
    if (index > start) parsePart(source.slice(start, index - 1), start, blocks);
    blocks.push({ block: { kind: "pagebreak" }, at: index });
    start = index + line.length;
  }
  parsePart(source.slice(start), start, blocks);
  if (blocks.at(-1)?.block.kind === "gap") blocks.pop();
  return blocks;
}

/** Appends the blocks of a text without page breaks, which starts at `offset`. */
function parsePart(text: string, offset: number, blocks: LocatedBlock[]): void {
  const formulas: { source: string; end: number }[] = [];
  const marked = text.replace(DISPLAY, (match: string, source: string, index: number) => {
    formulas.push({ source: source.trim(), end: index + match.length });
    return DISPLAY_MARK;
  });
  let used = 0;
  let lineStart = offset;
  for (const raw of marked.split("\n")) {
    if (raw.trim() === "") {
      const previous = blocks.findLast(({ block }) => block.kind !== "pagebreak");
      if (previous && previous.block.kind !== "gap") blocks.push({ block: { kind: "gap" }, at: lineStart });
      lineStart += raw.length + 1;
      continue;
    }
    let partStart = lineStart;
    raw.split(DISPLAY_MARK).forEach((part, i) => {
      if (i > 0) {
        const { source, end } = formulas[used++]!;
        blocks.push({ block: { kind: "display", source }, at: partStart });
        partStart = offset + end;
      }
      const line = part.trim().replace(/\s+/g, " ");
      const at = partStart + part.length - part.trimStart().length;
      partStart += part.length;
      if (line === "") return;
      const previous = blocks.at(-1)?.block;
      // A full stop after a formula stays beside it.
      if (i > 0 && previous?.kind === "display" && /^[.,;]$/.test(line)) previous.source += line;
      else blocks.push({ block: textBlock(line), at });
    });
    lineStart = partStart + 1;
  }
}

function textBlock(line: string): Block {
  const section = SECTION.exec(line);
  return section ? { kind: "section", label: section[1]!, text: section[2] ?? "" } : { kind: "paragraph", text: line };
}

const HEBREW_NUMERALS = "א ב ג ד ה ו ז ח ט י יא יב יג יד טו טז יז יח יט".split(" ");

export type SectionStyle = "hebrew" | "number";

/** The label that continues the sections in `text`, or null after the last label there is. */
export function nextSectionLabel(text: string, style: SectionStyle): string | null {
  const values = parseBlocks(text).flatMap((block) => {
    if (block.kind !== "section") return [];
    const name = block.label.slice(0, -1);
    const value = style === "number" ? Number(name) : HEBREW_NUMERALS.indexOf(name) + 1;
    return value > 0 ? [value] : [];
  });
  const next = (values.at(-1) ?? 0) + 1;
  if (style === "number") return next <= 99 ? `${next}.` : null;
  const name = HEBREW_NUMERALS[next - 1];
  return name ? `${name}.` : null;
}
