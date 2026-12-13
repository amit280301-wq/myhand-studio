import type { AtomClass, Delimiter } from "./ast";

const table = (text: string): [string, string][] =>
  text.trim().split(/\s+/).map((entry) => entry.split(":") as [string, string]);

/** Commands that stand for one character. */
export const SYMBOLS: ReadonlyMap<string, string> = new Map(
  table(`
  alpha:α beta:β gamma:γ delta:δ epsilon:ε varepsilon:ε zeta:ζ eta:η theta:θ vartheta:θ iota:ι kappa:κ lambda:λ
  mu:μ nu:ν xi:ξ omicron:ο pi:π varpi:π rho:ρ varrho:ρ sigma:σ varsigma:σ tau:τ upsilon:υ phi:φ varphi:φ chi:χ
  psi:ψ omega:ω Gamma:Γ Delta:Δ Theta:Θ Lambda:Λ Xi:Ξ Pi:Π Sigma:Σ Phi:Φ Psi:Ψ Omega:Ω
  infty:∞ partial:∂ nabla:∇ emptyset:∅ varnothing:∅ forall:∀ exists:∃ neg:¬ lnot:¬ degree:° ell:l
  le:≤ leq:≤ ge:≥ geq:≥ ne:≠ neq:≠ lt:< gt:> approx:≈ equiv:≡ sim:∼ in:∈ notin:∉ subset:⊂ subseteq:⊆
  to:→ rightarrow:→ longrightarrow:→ gets:← leftarrow:← Rightarrow:⇒ implies:⇒ Longrightarrow:⇒
  Leftrightarrow:⇔ iff:⇔ mid:| cdot:· times:× pm:± div:÷ cup:∪ cap:∩ land:∧ wedge:∧ lor:∨ vee:∨ ast:*
  prime:' backslash:\\ lbrace:{ rbrace:} {:{ }:} $:$ %:% _:_ &:& #:#
  `),
);

/** `\\mid` is the one symbol whose class differs from that of its character. */
export const RELATION_COMMANDS: ReadonlySet<string> = new Set(["mid"]);

export const BIG_OPERATORS: ReadonlyMap<string, { char: string; limits: boolean }> = new Map([
  ["sum", { char: "∑", limits: true }],
  ["prod", { char: "∏", limits: true }],
  ["int", { char: "∫", limits: false }],
]);

/** Function names, written as words. The value says whether limits go below. */
export const NAMES: ReadonlyMap<string, boolean> = new Map([
  ..."lim max min sup inf det gcd Pr limsup liminf argmax argmin".split(" ").map((n): [string, boolean] => [n, true]),
  ..."log ln lg exp sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh dim ker deg arg mod"
    .split(" ")
    .map((n): [string, boolean] => [n, false]),
]);

/** In glyph units. */
export const SPACES: ReadonlyMap<string, number> = new Map([
  [",", 0.2], [":", 0.3], [";", 0.35], ["!", -0.15], [" ", 0.5], ["quad", 1.3], ["qquad", 2.6],
]);

/** Commands that only change the typeface; handwriting has one. */
export const TYPEFACES: ReadonlySet<string> = new Set([
  "mathbb", "mathbf", "mathrm", "mathit", "mathcal", "mathsf", "mathfrak", "boldsymbol", "bm",
]);

/** Commands without any effect here. */
export const IGNORED: ReadonlySet<string> = new Set([
  "displaystyle", "textstyle", "limits", "nolimits", "nonumber", "notag", "big", "Big", "bigg", "Bigg",
]);

export const DELIMITER_COMMANDS: ReadonlyMap<string, Delimiter> = new Map([
  ["{", "{"], ["}", "}"], ["lbrace", "{"], ["rbrace", "}"], ["vert", "|"], ["lvert", "|"], ["rvert", "|"],
  ["|", "‖"], ["Vert", "‖"], ["lVert", "‖"], ["rVert", "‖"], ["langle", "⟨"], ["rangle", "⟩"],
  ["lfloor", "⌊"], ["rfloor", "⌋"], ["lceil", "⌈"], ["rceil", "⌉"],
]);

const CLASSES: ReadonlyMap<string, AtomClass> = new Map([
  ...[..."+-−×÷·±∪∩∧∨*"].map((c): [string, AtomClass] => [c, "bin"]),
  ...[..."=<>≤≥≠≈≡→←⇒⇔∈∉⊂⊆∼:"].map((c): [string, AtomClass] => [c, "rel"]),
  ...[..."(["].map((c): [string, AtomClass] => [c, "open"]),
  ...[...")]"].map((c): [string, AtomClass] => [c, "close"]),
  ...[...",;"].map((c): [string, AtomClass] => [c, "punct"]),
  ["{", "open"],
  ["}", "close"],
]);

export const classOf = (char: string): AtomClass => CLASSES.get(char) ?? "ord";
