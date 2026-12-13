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
