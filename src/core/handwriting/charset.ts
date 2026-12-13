export type CharGroupId =
  | "hebrew"
  | "digits"
  | "punctuation"
  | "latin-lower"
  | "latin-upper"
  | "math"
  | "greek";

export interface CharGroup {
  id: CharGroupId;
  /** Hebrew name, for the UI. */
  label: string;
  /** English name, for the printed sheet. */
  title: string;
  chars: readonly string[];
}

const group = (id: CharGroupId, label: string, title: string, chars: string): CharGroup => ({
  id,
  label,
  title,
  chars: [...chars],
});

/**
 * Every supported character, each in exactly one group.
 * The order determines calibration page numbers: when changing anything here, bump
 * `SHEET_LAYOUT_VERSION` so sheets that were already printed are not misread.
 */
export const CHAR_GROUPS: readonly CharGroup[] = [
  group("hebrew", "עברית", "Hebrew", "אבגדהוזחטיכךלמםנןסעפףצץקרשת"),
  group("digits", "ספרות", "Digits", "0123456789"),
  group("punctuation", "פיסוק", "Punctuation", ".,:;!?'\"-()[]{}/\\|@#%&*_₪$"),
  group("latin-lower", "אנגלית קטנות", "English lowercase", "abcdefghijklmnopqrstuvwxyz"),
  group("latin-upper", "אנגלית גדולות", "English uppercase", "ABCDEFGHIJKLMNOPQRSTUVWXYZ"),
  group("math", "מתמטיקה", "Math symbols", "+=<>×÷·±≤≥≠≈≡√∑∏∫∂∇∞→←⇒⇔∈∉⊂⊆∪∩∅∀∃¬∧∨∼°"),
  group("greek", "יוונית", "Greek", "αβγδεζηθικλμνξοπρστυφχψωΓΔΘΛΞΠΣΦΨΩ"),
];

export const ALL_CHARS: readonly string[] = CHAR_GROUPS.flatMap((g) => g.chars);

/** Look-alikes that are written the same way as a supported character. */
const ALIASES: Readonly<Record<string, string>> = {
  "״": '"', "“": '"', "”": '"', "„": '"',
  "׳": "'", "’": "'", "‘": "'", "`": "'",
  "־": "-", "–": "-", "—": "-", "−": "-",
  "⋅": "·", "∙": "·", "∣": "|", "∗": "*",
  "ϵ": "ε", "ϕ": "φ", "\u00b5": "\u03bc", "\u2206": "\u0394", "\u2126": "\u03a9",
  "~": "∼",
};

/** The character whose glyph should be used to write `char`. */
export const canonicalChar = (char: string): string => ALIASES[char] ?? char;
