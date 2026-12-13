export type Block =
  | { kind: "paragraph"; text: string }
  | { kind: "section"; label: string; text: string }
  /** `$$...$$`: LaTeX on lines of its own. */
  | { kind: "display"; source: string }
  | { kind: "gap" };

/** Hebrew numerals 1-19 ("א.", "יב)"), or "1." / "12)", followed by a space or nothing else. */
const SECTION = /^((?:י[א-ט]|ט[וז]|[א-ת]|\d{1,2})[.)])(?:\s+(.*))?$/;

/** Display math may span lines, but not a blank one, so that an unclosed `$$` cannot swallow the page. */
const DISPLAY = /\$\$((?:(?!\n[ \t]*\n|\$\$)[\s\S])+)\$\$/g;
/** Marks the place of a display formula while the text is split into lines. */
const DISPLAY_MARK = "\uE000";

/** One block per line of text and per display formula; blank lines (however many) become one gap. */
export function parseBlocks(text: string): Block[] {
  const formulas: string[] = [];
  const marked = text
    .replaceAll(DISPLAY_MARK, "")
    .replace(/\r\n?/g, "\n")
    .replace(DISPLAY, (_, source: string) => {
      formulas.push(source.trim());
      return DISPLAY_MARK;
    });
  const blocks: Block[] = [];
  for (const raw of marked.split("\n")) {
    if (raw.trim() === "") {
      if (blocks.length > 0 && blocks.at(-1)!.kind !== "gap") blocks.push({ kind: "gap" });
      continue;
    }
    raw.split(DISPLAY_MARK).forEach((part, i) => {
      if (i > 0) blocks.push({ kind: "display", source: formulas.shift()! });
      const line = part.trim().replace(/\s+/g, " ");
      const previous = blocks.at(-1);
      if (line === "") return;
      // A full stop after a formula stays beside it.
      if (i > 0 && previous?.kind === "display" && /^[.,;]$/.test(line)) previous.source += line;
      else blocks.push(textBlock(line));
    });
  }
  if (blocks.at(-1)?.kind === "gap") blocks.pop();
  return blocks;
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
