/** TeX's atom classes; they decide the spacing between neighbours. */
export type AtomClass = "ord" | "op" | "bin" | "rel" | "open" | "close" | "punct";

/** "" is an invisible delimiter (`\left.`). */
export type Delimiter = "" | "(" | ")" | "[" | "]" | "{" | "}" | "|" | "‖" | "⟨" | "⟩" | "⌊" | "⌋" | "⌈" | "⌉";

export type MathNode =
  | { kind: "symbol"; char: string; cls: AtomClass }
  /** `\text{...}`, possibly in Hebrew. */
  | { kind: "text"; text: string }
  /** An upright name such as log. `limits`: subscripts go below it in display style. */
  | { kind: "name"; text: string; limits: boolean }
  /** ∑, ∏ or ∫, larger than a letter. */
  | { kind: "bigop"; char: string; limits: boolean }
  | { kind: "row"; body: MathNode[] }
  | { kind: "frac"; num: MathNode; den: MathNode }
  | { kind: "sqrt"; body: MathNode; index: MathNode | null }
  /** `\boxed{...}`: a rectangle around a result. */
  | { kind: "boxed"; body: MathNode }
  | { kind: "scripts"; base: MathNode; sup: MathNode | null; sub: MathNode | null }
  /** Delimiters that grow with what is between them. */
  | { kind: "fence"; left: Delimiter; right: Delimiter; body: MathNode }
  /** `align`: "center" for matrices, "left" for cases, "relation" for aligned equations. */
  | { kind: "grid"; align: "center" | "left" | "relation"; rows: MathNode[][] }
  /** In glyph units. */
  | { kind: "space"; width: number }
  | { kind: "dots"; direction: "vertical" | "diagonal" }
  /** A command this engine does not know; written out as its name. */
  | { kind: "unknown"; command: string };
