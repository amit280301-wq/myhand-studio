export type Token =
  /** `\name`; `raw` is the unparsed argument of commands that take plain text. */
  | { type: "command"; name: string; raw?: string }
  | { type: "char"; char: string }
  | { type: "hebrew"; text: string }
  | { type: "{" | "}" | "^" | "_" | "&" | "newline" };

const RAW_ARGUMENT = new Set(["text", "textbf", "textit", "textrm", "mbox", "operatorname", "begin", "end"]);

/** Never fails: characters without a meaning are passed on as they are. O(n). */
export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let at = 0;
  while (at < source.length) {
    const char = String.fromCodePoint(source.codePointAt(at)!);
    if (char === "\\") {
      const name = /^(?:[A-Za-z]+|[\s\S])/u.exec(source.slice(at + 1, at + 40))?.[0] ?? "";
      at += 1 + name.length;
      if (name === "\\") {
        // The optional row distance, as in \\[4pt].
        at += /^\s*\[-?[\d.]+\s*[a-z]{2}\]/.exec(source.slice(at, at + 30))?.[0].length ?? 0;
        tokens.push({ type: "newline" });
      } else if (RAW_ARGUMENT.has(name)) {
        const star = source[at] === "*" ? 1 : 0;
        const argument = rawArgument(source, at + star);
        if (argument) at = argument.end;
        tokens.push({ type: "command", name, raw: argument?.text ?? "" });
      } else if (name !== "") {
        tokens.push({ type: "command", name: /\s/.test(name) ? " " : name });
      }
      continue;
    }
    if (/[\u0590-\u05ff]/.test(char)) {
      const text = /^[\u0590-\u05ff]+(?:[ "'״׳-]+[\u0590-\u05ff]+)*/.exec(source.slice(at))![0];
      tokens.push({ type: "hebrew", text });
      at += text.length;
      continue;
    }
    at += char.length;
    if (char === "{" || char === "}" || char === "^" || char === "_" || char === "&") tokens.push({ type: char });
    else if (char === "~") tokens.push({ type: "command", name: " " });
    else if (!/[\s\p{Cf}]/u.test(char)) tokens.push({ type: "char", char });
  }
  return tokens;
}

/** The text in the braces that start at or after `at`; an unclosed one runs to the end. */
function rawArgument(source: string, at: number): { text: string; end: number } | null {
  let start = at;
  while (/\s/.test(source[start] ?? "")) start++;
  if (source[start] !== "{") return null;
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    if (source[i] === "\\") i++;
    else if (source[i] === "{") depth++;
    else if (source[i] === "}" && --depth === 0) return { text: source.slice(start + 1, i), end: i + 1 };
  }
  return { text: source.slice(start + 1), end: source.length };
}
