import type { HandwritingProfile } from "../handwriting/types";
import { createRng } from "../random/prng";
import type { Box } from "../types";
import { resolveBidi, visualOrder, type BidiText } from "./bidi";
import { parseBlocks } from "./blocks";
import { DEFAULT_OPTIONS, type LayoutOptions } from "./options";
import type { Matrix, PageBackground, Scene, SceneItem, ScenePage } from "./scene";
import { Shaper, type ShapedGlyph, type ShapedWord } from "./shape";
import { wrapWords } from "./wrap";

/** Space between a section label and its text, in glyph units. */
const LABEL_GAP = 0.8;

/** Room above the first baseline under a picture, in glyph units: tall letters plus some air. */
const ASCENT = 2.2;
/** Least distance of a picture from the top of the page, in points. */
const MIN_IMAGE_TOP = 14;

const PAPER_ID = "paper";
const QUESTION_ID = "question";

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
  const blocks = parseBlocks(text);
  blocks.forEach((block, i) => {
    if (block.kind === "gap") return writer.skipLine();
    if (i > 0 && blocks[i - 1]!.kind !== "gap") writer.spaceParagraph();
    let indent = 0;
    let label: Line | null = null;
    if (block.kind === "section") {
      const bidi = resolveBidi(block.label);
      const words = shaper.shape(bidi, `${i}/label`, width);
      indent = Math.min(width / 2, Math.max(options.sectionIndent, lineWidth(words) + LABEL_GAP * glyphSize));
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
  return { ink: options.ink, images: sceneImages(options), pages: writer.pages, warnings };
}

function sceneImages({ background, backgroundImage, question }: LayoutOptions): Scene["images"] {
  return {
    ...(background === "image" && backgroundImage ? { [PAPER_ID]: backgroundImage } : {}),
    ...(question ? { [QUESTION_ID]: question.image } : {}),
  };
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
  /** Position in line pitches below the first baseline; paragraph spacing can make it fractional. */
  #line = 0;
  /** Lines written on this page so far. */
  #row = 0;
  #lineCount = 0;
  #word = 0;
  #item = 0;

  constructor(options: LayoutOptions) {
    this.#options = options;
    const { page, margins, linePitch } = options;
    this.#linesPerPage = Math.max(1, Math.floor((page.height - margins.bottom - margins.top) / linePitch) + 1);
    this.#addPage();
    if (options.question) this.#placeQuestion(options.question);
  }

  /** Leaves a blank line, except at the top of a page. */
  skipLine(): void {
    if (this.#line > 0) this.#line++;
  }

  spaceParagraph(): void {
    const { background, paragraphSpacing } = this.#options;
    const lined = background === "ruled" || background === "grid";
    if (this.#line > 0) this.#line += lined ? Math.round(paragraphSpacing) : paragraphSpacing;
  }

  /** Centres the question above the text, which starts on the first free line. */
  #placeQuestion({ image, width }: NonNullable<LayoutOptions["question"]>): void {
    const { page, margins, linePitch, glyphSize } = this.#options;
    const top = Math.max(MIN_IMAGE_TOP, margins.top - linePitch);
    const room = { width: page.width - margins.left - margins.right, height: page.height - margins.bottom - top };
    const scale = Math.min((room.width * width) / image.width, room.height / image.height);
    const minX = margins.left + (room.width - image.width * scale) / 2;
    const maxY = top + image.height * scale;
    const box = { minX, minY: top, maxX: minX + image.width * scale, maxY };
    this.pages[0]!.items.push({ kind: "image", id: QUESTION_ID, image: QUESTION_ID, box });
    this.#line = Math.max(0, Math.ceil((maxY + ASCENT * glyphSize - margins.top) / linePitch));
  }

  /** Writes parts that share a baseline. */
  writeLine(parts: readonly Line[]): void {
    if (this.#line > this.#linesPerPage - 1) this.#addPage();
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
    this.#row++;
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
    const common = { id: `g${this.#item++}`, char, word, line: this.#row };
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
    this.#row = 0;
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
function pageBackground({ background, backgroundImage, page, margins, linePitch }: LayoutOptions): PageBackground {
  if (background === "image" && backgroundImage) {
    return { kind: "image", image: PAPER_ID, box: coverBox(backgroundImage, page) };
  }
  if (background === "blank" || background === "image") return { kind: "blank" };
  const firstRule = margins.top + 1.5;
  const top = background === "grid" ? firstRule % linePitch : firstRule;
  return { kind: background, top, spacing: linePitch };
}

/** The smallest centred box with the picture's proportions that leaves no part of the page bare. */
function coverBox(image: { width: number; height: number }, page: { width: number; height: number }): Box {
  const scale = Math.max(page.width / image.width, page.height / image.height);
  const minX = (page.width - image.width * scale) / 2;
  const minY = (page.height - image.height * scale) / 2;
  return { minX, minY, maxX: minX + image.width * scale, maxY: minY + image.height * scale };
}
