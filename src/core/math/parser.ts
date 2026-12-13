import type { Delimiter, MathNode } from "./ast";
import {
  BIG_OPERATORS, DELIMITER_COMMANDS, IGNORED, NAMES, RELATION_COMMANDS, SPACES, SYMBOLS, TYPEFACES, classOf,
} from "./symbols";
import { tokenize, type Token } from "./tokenizer";

/** Deeper nesting is dropped, so that no input can exhaust the stack. */
const MAX_DEPTH = 40;

const DELIMITER_CHARS: Readonly<Record<string, Delimiter>> = {
  "(": "(", ")": ")", "[": "[", "]": "]", "|": "|", "<": "⟨", ">": "⟩", "⟨": "⟨", "⟩": "⟩", ".": "",
};

const MATRICES: Readonly<Record<string, [left: Delimiter, right: Delimiter]>> = {
  matrix: ["", ""], smallmatrix: ["", ""], pmatrix: ["(", ")"], bmatrix: ["[", "]"],
  Bmatrix: ["{", "}"], vmatrix: ["|", "|"], Vmatrix: ["‖", "‖"],
};

/** Parses LaTeX math. Never throws: incomplete input gives the part that makes sense. */
export function parseMath(source: string): MathNode {
  return new Parser(tokenize(source)).parse();
}

const row = (body: MathNode[]): MathNode => (body.length === 1 ? body[0]! : { kind: "row", body });
const isCommand = (token: Token | undefined, name: string): boolean => token?.type === "command" && token.name === name;

class Parser {
  readonly #tokens: readonly Token[];
  #at = 0;
  #depth = 0;

  constructor(tokens: readonly Token[]) {
    this.#tokens = tokens;
  }

  /** Line breaks outside any environment act as if the whole formula were `aligned`. */
  parse(): MathNode {
    const rows = this.#rows(() => false);
    return rows.length > 1 || rows[0]!.length > 1 ? { kind: "grid", align: "relation", rows } : rows[0]![0]!;
  }

  #peek(): Token | undefined {
    return this.#tokens[this.#at];
  }

  /** Cells up to a token that satisfies `end` (which is left unread) or the end of the input. */
  #rows(end: (token: Token) => boolean): MathNode[][] {
    const rows: MathNode[][] = [[]];
    const stop = (token: Token): boolean => token.type === "&" || token.type === "newline" || end(token);
    for (;;) {
      rows.at(-1)!.push(this.#list(stop));
      const token = this.#peek();
      if (!token || end(token)) break;
      this.#at++;
      if (token.type === "newline") rows.push([]);
    }
    // A line break after the last row does not start another one.
    const last = rows.at(-1)!;
    if (rows.length > 1 && last.length === 1 && isEmpty(last[0]!)) rows.pop();
    return rows;
  }

  #list(stop: (token: Token) => boolean): MathNode {
    const body: MathNode[] = [];
    for (let token = this.#peek(); token && !stop(token); token = this.#peek()) {
      const node = this.#scripted();
      if (node) body.push(node);
    }
    return row(body);
  }

  /** One atom with its sub- and superscripts. Null for tokens that draw nothing. */
  #scripted(): MathNode | null {
    const first = this.#peek();
    const bare = first?.type === "^" || first?.type === "_";
    let base = bare ? null : this.#atom();
    if (!bare && !base) return null;
    const sup: MathNode[] = [];
    const sub: MathNode[] = [];
    for (let token = this.#peek(); token; token = this.#peek()) {
      if (isCommand(token, "limits") || isCommand(token, "nolimits")) {
        if (base?.kind === "bigop" || base?.kind === "name") base = { ...base, limits: isCommand(token, "limits") };
        this.#at++;
      } else if (token.type === "char" && token.char === "'") {
        this.#at++;
        sup.push({ kind: "symbol", char: "'", cls: "ord" });
      } else if (token.type === "^" || token.type === "_") {
        this.#at++;
        (token.type === "^" ? sup : sub).push(this.#argument());
      } else break;
    }
    const result = base ?? row([]);
    if (sup.length + sub.length === 0) return result;
    return { kind: "scripts", base: result, sup: sup.length ? row(sup) : null, sub: sub.length ? row(sub) : null };
  }

  /** A braced group or a single atom; empty when there is none. */
  #argument(): MathNode {
    const token = this.#peek();
    if (!token || ["}", "&", "newline", "^", "_"].includes(token.type) || isCommand(token, "right") || isCommand(token, "end")) {
      return row([]);
    }
    return this.#atom() ?? row([]);
  }

  #atom(): MathNode | null {
    const token = this.#peek()!;
    this.#at++;
    if (this.#depth >= MAX_DEPTH) return null;
    this.#depth++;
    try {
      switch (token.type) {
        case "{":
          return this.#group();
        case "char":
          return { kind: "symbol", char: token.char, cls: classOf(token.char) };
        case "hebrew":
          return { kind: "text", text: token.text };
        case "command":
          return this.#command(token.name, token.raw ?? "");
        default:
          return null; // a closing brace or separator in the wrong place
      }
    } finally {
      this.#depth--;
    }
  }

  #group(): MathNode {
    const body = this.#list((token) => token.type === "}");
    this.#at++;
    // Kept as a row, so that the braces also group the spacing, as in {-}1.
    return body.kind === "row" ? body : { kind: "row", body: [body] };
  }

  #command(name: string, raw: string): MathNode | null {
    const bigop = BIG_OPERATORS.get(name);
    if (bigop) return { kind: "bigop", ...bigop };
    const symbol = SYMBOLS.get(name);
    if (symbol) return { kind: "symbol", char: symbol, cls: RELATION_COMMANDS.has(name) ? "rel" : classOf(symbol) };
    const limits = NAMES.get(name);
    if (limits !== undefined) return { kind: "name", text: name, limits };
    const space = SPACES.get(name);
    if (space !== undefined) return { kind: "space", width: space };
    const delimiter = DELIMITER_COMMANDS.get(name);
    if (delimiter) return { kind: "fence", left: delimiter, right: "", body: row([]) };
    if (TYPEFACES.has(name)) return this.#argument();
    if (IGNORED.has(name)) return null;
    switch (name) {
      case "frac": case "dfrac": case "tfrac": case "cfrac": {
        const num = this.#argument();
        return { kind: "frac", num, den: this.#argument() };
      }
      case "sqrt": {
        const index = this.#optional();
        return { kind: "sqrt", index, body: this.#argument() };
      }
      case "boxed":
        return { kind: "boxed", body: this.#argument() };
      case "left":
        return this.#fence();
      case "right": case "middle":
        // `\middle|` keeps its size; a stray `\right` draws nothing.
        this.#delimiter();
        return name === "middle" ? { kind: "symbol", char: "|", cls: "rel" } : null;
      case "text": case "textbf": case "textit": case "textrm": case "mbox":
        return { kind: "text", text: raw.replace(/\\([%$&#_{}])/g, "$1") };
      case "operatorname":
        return { kind: "name", text: raw.trim(), limits: false };
      case "begin":
        return this.#environment(raw.trim().replace(/\*$/, ""));
      case "end":
        return null;
      case "dots": case "ldots": case "cdots": case "dotsc": case "dotsb": {
        const char = name === "cdots" || name === "dotsb" ? "·" : ".";
        return { kind: "row", body: Array.from({ length: 3 }, () => ({ kind: "symbol", char, cls: "ord" }) as const) };
      }
      case "vdots":
        return { kind: "dots", direction: "vertical" };
      case "ddots":
        return { kind: "dots", direction: "diagonal" };
      default:
        return { kind: "unknown", command: `\\${name}` };
    }
  }

  /** The [n] of \sqrt[n]. */
  #optional(): MathNode | null {
    const token = this.#peek();
    if (token?.type !== "char" || token.char !== "[") return null;
    this.#at++;
    const body = this.#list((t) => t.type === "}" || (t.type === "char" && t.char === "]"));
    const end = this.#peek();
    if (end?.type === "char") this.#at++;
    return body;
  }

  #fence(): MathNode {
    const left = this.#delimiter();
    const body = this.#list((t) => isCommand(t, "right") || isCommand(t, "end") || ["}", "&", "newline"].includes(t.type));
    if (!isCommand(this.#peek(), "right")) return { kind: "fence", left, body, right: "" };
    this.#at++;
    return { kind: "fence", left, body, right: this.#delimiter() };
  }

  #delimiter(): Delimiter {
    const token = this.#peek();
    const found =
      token?.type === "char" ? DELIMITER_CHARS[token.char]
      : token?.type === "command" ? DELIMITER_COMMANDS.get(token.name)
      : undefined;
    if (found !== undefined) this.#at++;
    return found ?? "";
  }

  #environment(name: string): MathNode {
    const rows = this.#rows((token) => isCommand(token, "end"));
    this.#at++;
    const matrix = MATRICES[name];
    if (matrix) {
      const body: MathNode = { kind: "grid", align: "center", rows };
      return matrix[0] ? { kind: "fence", left: matrix[0], right: matrix[1], body } : body;
    }
    if (name === "cases") return { kind: "fence", left: "{", right: "", body: { kind: "grid", align: "left", rows } };
    if (rows.length === 1 && rows[0]!.length === 1) return rows[0]![0]!;
    return { kind: "grid", align: "relation", rows };
  }
}

const isEmpty = (node: MathNode): boolean => node.kind === "row" && node.body.length === 0;

/** Unknown commands in a formula, in order of appearance. */
export function unknownCommands(node: MathNode): string[] {
  switch (node.kind) {
    case "unknown": return [node.command];
    case "row": return node.body.flatMap(unknownCommands);
    case "frac": return [node.num, node.den].flatMap(unknownCommands);
    case "sqrt": return [...(node.index ? unknownCommands(node.index) : []), ...unknownCommands(node.body)];
    case "scripts": return [node.base, node.sub, node.sup].flatMap((part) => (part ? unknownCommands(part) : []));
    case "fence": case "boxed": return unknownCommands(node.body);
    case "grid": return node.rows.flat().flatMap(unknownCommands);
    default: return [];
  }
}
