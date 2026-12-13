import type { HandwritingProfile } from "../handwriting/types";
import { createRng } from "../random/prng";
import { resolveBidi, visualOrder, type BidiText } from "./bidi";
import { parseBlocks } from "./blocks";
import { DEFAULT_OPTIONS, type LayoutOptions } from "./options";
import type { Matrix, PageBackground, Scene, SceneItem, ScenePage } from "./scene";
import { Shaper, type ShapedGlyph, type ShapedWord } from "./shape";
import { wrapWords } from "./wrap";

/** Space between a section label and its text, and the least total indent; in glyph units. */
const LABEL_GAP = 0.8;
const MIN_INDENT = 2.2;

/** Writes `text` in the given handwriting. Same input, same scene. */
export function layoutDocument(
  text: string,
  profile: HandwritingProfile,
  overrides: Partial<LayoutOptions> = {},
): Scene {
  const options = { ...DEFAULT_OPTIONS, ...overrides };
  const { page, margins, glyphSize } = options;
  const right = page.width - margins.right;
  const width = right - margins.left;
  if (!(width > 0 && options.linePitch > 0 && glyphSize > 0)) throw new Error("layoutDocument: no room to write");

  const shaper = new Shaper(profile, options);
  const writer = new PageWriter(options);
  parseBlocks(text).forEach((block, i) => {
    if (block.kind === "gap") return writer.skipLine();
    let indent = 0;
    let label: Line | null = null;
    if (block.kind === "section") {
      const bidi = resolveBidi(block.label);
      const words = shaper.shape(bidi, `${i}/label`, width);
      indent = Math.min(width / 2, Math.max(MIN_INDENT * glyphSize, lineWidth(words) + LABEL_GAP * glyphSize));
      label = { bidi, words, right };
    }
    const bidi = resolveBidi(block.text);
    const words = shaper.shape(bidi, `${i}`, width - indent);
    const ranges = wrapWords(words.map((w) => w.width), words.map((w) => w.gap), width - indent);
    const lines = ranges.map(({ start, end }): Line => ({ bidi, words: words.slice(start, end), right: right - indent }));
    if (label) writer.writeLine(lines[0] ? [label, lines[0]] : [label]);
    lines.slice(label ? 1 : 0).forEach((line) => writer.writeLine([line]));
  });

  const warnings = [...shaper.missing].map(([char, count]) => ({ kind: "missing-glyph" as const, char, count }));
  return { ink: options.ink, images: {}, pages: writer.pages, warnings };
}

/** Words in logical order, to be written leftwards from `right`. */
interface Line {
  bidi: BidiText;
  words: readonly ShapedWord[];
  right: number;
}

const lineWidth = (words: readonly ShapedWord[]): number =>
  words.reduce((sum, word, i) => sum + word.width + (i === 0 ? 0 : word.gap), 0);

/** Places lines on pages and starts a new page when one is full. */
class PageWriter {
  readonly pages: ScenePage[] = [];
  readonly #options: LayoutOptions;
  readonly #linesPerPage: number;
  #line = 0;
  #lineCount = 0;
  #word = 0;
  #item = 0;

  constructor(options: LayoutOptions) {
    this.#options = options;
    const { page, margins, linePitch } = options;
    this.#linesPerPage = Math.max(1, Math.floor((page.height - margins.bottom - margins.top) / linePitch) + 1);
    this.#addPage();
  }

  /** Leaves a blank line, except at the top of a page. */
  skipLine(): void {
    if (this.#line > 0) this.#line++;
  }

  /** Writes parts that share a baseline. */
  writeLine(parts: readonly Line[]): void {
    if (this.#line >= this.#linesPerPage) this.#addPage();
    const { seed, variation, margins, linePitch, glyphSize, page } = this.#options;
    const rng = createRng(seed, `line/${this.#lineCount++}`);
    // The hand drifts slowly off the rule: a slight slope plus a shallow wave.
    const slope = rng.gaussian(0.0022 * variation.baseline);
    const wave = rng.gaussian(0.05 * variation.baseline) * glyphSize;
    const phase = rng.range(0, 2 * Math.PI);
    const baseline = margins.top + this.#line * linePitch;
    const startX = page.width - margins.right;
    const drift = (x: number): number => baseline + (x - startX) * slope + wave * Math.sin(phase + x / 70);
    for (const part of parts) this.#writePart(part, drift);
    this.#line++;
  }

  #writePart({ bidi, words, right }: Line, baselineAt: (x: number) => number): void {
    const first = words[0]?.glyphs[0];
    const last = words.at(-1)?.glyphs.at(-1);
    if (!first || !last) return;
    const glyphs = new Map<number, { glyph: ShapedGlyph; word: number }>();
    const gaps = new Map<number, number>();
    words.forEach((word, i) => {
      // The space character just before a word carries its gap.
      if (i > 0) gaps.set(bidi.text.lastIndexOf(" ", word.glyphs[0]!.index), word.gap);
      for (const glyph of word.glyphs) glyphs.set(glyph.index, { glyph, word: this.#word });
      this.#word++;
    });
    let x = right - lineWidth(words);
    for (const index of visualOrder(bidi, first.index, last.index + last.char.length)) {
      x += gaps.get(index) ?? 0;
      const entry = glyphs.get(index);
      if (!entry) continue;
      this.pages.at(-1)!.items.push(this.#place(entry.glyph, entry.word, x, baselineAt(x)));
      x += entry.glyph.advance;
    }
  }

  #place(glyph: ShapedGlyph, word: number, x: number, baseline: number): SceneItem {
    const { char, variant, scale, advance, penWidth, opacity } = glyph;
    const y = baseline + glyph.dy;
    const common = { id: `g${this.#item++}`, char, word, line: this.#line };
    if (!variant) {
      const inset = 0.1 * scale;
      return { ...common, kind: "placeholder", box: { minX: x + inset, minY: y - scale, maxX: x + advance - inset, maxY: y } };
    }
    const transform = glyphMatrix(glyph, x, y, variant.advance / 2);
    return { ...common, kind: "glyph", variantId: variant.id, strokes: variant.strokes, transform, penWidth, opacity };
  }

  #addPage(): void {
    const { width, height } = this.#options.page;
    this.pages.push({ width, height, background: pageBackground(this.#options), items: [] });
    this.#line = 0;
  }
}

/** Shear, then rotate around the middle of the baseline, then scale and move. */
function glyphMatrix({ scale, slant, rotation }: ShapedGlyph, x: number, y: number, middle: number): Matrix {
  const cos = Math.cos(rotation) * scale;
  const sin = Math.sin(rotation) * scale;
  const shear = -Math.tan(slant); // y is down, so this leans the top to the right
  return [cos, sin, cos * shear - sin, sin * shear + cos, x + middle * (scale - cos), y - middle * sin];
}

/** Rules run just under the baselines and fill the whole page. */
function pageBackground({ background, margins, linePitch }: LayoutOptions): PageBackground {
  if (background === "blank") return { kind: "blank" };
  const firstRule = margins.top + 1.5;
  const top = background === "grid" ? firstRule % linePitch : firstRule;
  return { kind: background, top, spacing: linePitch };
}
