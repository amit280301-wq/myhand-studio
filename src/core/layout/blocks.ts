export type Block =
  | { kind: "paragraph"; text: string }
  | { kind: "section"; label: string; text: string }
  | { kind: "gap" };

/** Hebrew numerals 1-19 ("א.", "יב)"), or "1." / "12)", followed by a space or nothing else. */
const SECTION = /^((?:י[א-ט]|ט[וז]|[א-ת]|\d{1,2})[.)])(?:\s+(.*))?$/;

/** One block per line of text; blank lines (however many) become one gap. */
export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.trim().replace(/\s+/g, " ");
    if (line === "") {
      if (blocks.length > 0 && blocks.at(-1)!.kind !== "gap") blocks.push({ kind: "gap" });
      continue;
    }
    const section = SECTION.exec(line);
    blocks.push(
      section ? { kind: "section", label: section[1]!, text: section[2] ?? "" } : { kind: "paragraph", text: line },
    );
  }
  if (blocks.at(-1)?.kind === "gap") blocks.pop();
  return blocks;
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
