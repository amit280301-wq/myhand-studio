import type { HandwritingProfile } from "../handwriting/types";
import { shrinkToFit, type MathBox } from "../math/box";
import { createRng } from "../random/prng";
import type { Box } from "../types";
import { visualOrder, type BidiText } from "./bidi";
import { parseBlocks, type Block } from "./blocks";
import { applyMoves } from "./edits";
import { parseParagraph } from "./inlineMath";
import { QUESTION_ID } from "./itemId";
import { addMarks, labelMark } from "./marks";
import { DEFAULT_OPTIONS, isLined, type LayoutOptions } from "./options";
import { ASCENT, placeQuestion } from "./question";
import { DRAWN, type GlyphItem, type LayoutWarning, type Matrix, type PageBackground, type PlaceholderItem, type Scene, type ScenePage } from "./scene";
import { Shaper, type ShapedPiece, type ShapedWord, type WrittenGlyph } from "./shape";
import { wrapWords } from "./wrap";

/** Space between a section label and its text, in glyph units. */
const LABEL_GAP = 0.8;
/** More space for a circle around the label. */
const CIRCLE_GAP = 0.5;
/** Height of page numbers above the edge of the paper, as a share of the bottom margin. */
const NUMBER_HEIGHT = 0.4;
/** What a line of text takes up above and below its baseline, in glyph units, when it meets a tall formula. */
const TEXT_ASCENT = 1.75;
const TEXT_DESCENT = 0.4;
/** Air above and below a formula on its own lines, in glyph units. */
const DISPLAY_PADDING = 0.3;
/** How much less the hand drifts on lined paper, where it follows the rule. */
const LINED_DRIFT = 0.3;

const PAPER_ID = "paper";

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
  const rowPitch = isLined(options) ? options.linePitch : null;
  // Page breaks do not count, so adding one changes neither the ids nor the writing.
  let count = 0;
  let previous: Block["kind"] | null = null;
  for (const block of parseBlocks(text)) {
    if (block.kind === "pagebreak") {
      writer.breakPage();
      continue;
    }
    const key = `${count++}`;
    const id = `b${key}`;
    if (block.kind !== "gap" && previous !== null && previous !== "gap") writer.spaceParagraph();
    previous = block.kind;
    if (block.kind === "gap") {
      writer.skipLine();
      continue;
    }
    if (block.kind === "display") {
      writer.writeDisplay(shaper.display(block.source, key, rowPitch, `${id}/m0`), `${id}/m0`);
      continue;
    }
    let indent = 0;
    let labelLine: Line | null = null;
    if (block.kind === "section") {
      const label = parseParagraph(block.label);
      const words = shaper.shape(label, `${key}/label`, `${id}/L`, width);
      const gap = LABEL_GAP + (labelMark(options, `${id}/L0`) === "circle" ? CIRCLE_GAP : 0);
      indent = Math.min(width / 2, Math.max(options.sectionIndent, lineWidth(words) + gap * glyphSize));
      labelLine = { bidi: label.bidi, words, right };
    }
    const paragraph = parseParagraph(block.text);
    const words = shaper.shape(paragraph, key, `${id}/w`, width - indent);
    const ranges = wrapWords(words.map((w) => w.width), words.map((w) => w.gap), width - indent);
    const lines = ranges.map(({ start, end }): Line => ({ bidi: paragraph.bidi, words: words.slice(start, end), right: right - indent }));
    if (labelLine) writer.writeLine(lines[0] ? [labelLine, lines[0]] : [labelLine]);
    lines.slice(labelLine ? 1 : 0).forEach((line) => writer.writeLine([line]));
  }
  // Numbers have their own shaper: turning them on must not change the variants in the text.
  const numbers = new Shaper(profile, options);
  if (options.pageNumbers) {
    writer.numberPages((n) => {
      const label = parseParagraph(`${n}`);
      const words = numbers.shape(label, `page/${n}`, `n${n}/w`, width);
      return { bidi: label.bidi, words, right: (page.width + lineWidth(words)) / 2 };
    });
  }
  for (const written of writer.pages) written.items = addMarks(applyMoves(written.items, options.edits), options);
  const warnings = (kind: LayoutWarning["kind"], counts: ReadonlyMap<string, number>): LayoutWarning[] =>
    [...counts].map(([char, count]) => ({ kind, char, count }));
  return {
    ink: options.ink,
    images: sceneImages(options),
    pages: writer.pages,
    warnings: [
      ...warnings("missing-glyph", sumCounts(shaper.missing, numbers.missing)),
      ...warnings("fallback-glyph", sumCounts(shaper.fallbacks, numbers.fallbacks)),
      ...warnings("unknown-command", shaper.unknownCommands),
    ],
  };
}

function sumCounts(a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): Map<string, number> {
  const sum = new Map(a);
  for (const [char, count] of b) sum.set(char, (sum.get(char) ?? 0) + count);
  return sum;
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
  /** Free height above the baseline at `#line`, in points. */
  #room = 0;
  /** Lines written on this page so far. */
  #row = 0;
  #lineCount = 0;
  #word = 0;
  #breaks = 0;

  constructor(options: LayoutOptions) {
    this.#options = options;
    const { page, margins, linePitch } = options;
    this.#linesPerPage = Math.max(1, Math.floor((page.height - margins.bottom - margins.top) / linePitch) + 1);
    this.#addPage();
    this.#placeQuestion();
  }

  /** Starts a new page, also when this one is empty. */
  breakPage(): void {
    this.#addPage();
    this.pages.at(-1)!.startedBy = this.#breaks++;
  }

  numberPages(numberLine: (n: number) => Line): void {
    const { height } = this.#options.page;
    const baseline = height - Math.max(12, this.#options.margins.bottom * NUMBER_HEIGHT);
    this.#row = -1;
    this.pages.forEach((page, i) => this.#writePart(numberLine(i + 1), () => baseline, page));
  }

  /** Leaves a blank line, except at the top of a page. */
  skipLine(): void {
    if (this.#line > 0) this.#advance(1);
  }

  spaceParagraph(): void {
    const { paragraphSpacing } = this.#options;
    if (this.#line > 0) this.#advance(isLined(this.#options) ? Math.round(paragraphSpacing) : paragraphSpacing);
  }

  #advance(lines: number): void {
    this.#line += lines;
    this.#room += lines * this.#options.linePitch;
  }

  /** The text starts on the first free line under the question. */
  #placeQuestion(): void {
    const { margins, linePitch, glyphSize } = this.#options;
    const placement = placeQuestion(this.#options);
    if (!placement) return;
    const { box, bottom } = placement;
    this.pages[0]!.items.push({ kind: "image", id: QUESTION_ID, image: QUESTION_ID, box });
    this.#line = Math.max(0, Math.ceil((bottom + ASCENT * glyphSize - margins.top) / linePitch));
    this.#room = margins.top + this.#line * linePitch - bottom;
  }

  /** Writes parts that share a baseline. */
  writeLine(parts: readonly Line[]): void {
    const maths = parts.flatMap((part) => part.words).flatMap((word) => word.pieces).filter((piece) => piece.kind === "math");
    const ascent = Math.max(0, ...maths.map(({ box }) => box.ascent));
    const descent = Math.max(0, ...maths.map(({ box }) => box.descent));
    this.#writeRow(ascent, descent, (baselineAt) => {
      for (const part of parts) this.#writePart(part, baselineAt);
    });
  }

  /** Writes a formula on its own lines, all of it on one page. */
  writeDisplay(formula: MathBox, id: string): void {
    const { page, margins, linePitch, glyphSize, mathAlign } = this.#options;
    const room = { width: page.width - margins.left - margins.right, height: page.height - margins.top - margins.bottom };
    const box = shrinkToFit(formula, room.width, Math.max(linePitch, room.height - linePitch));
    if (box.parts.length === 0) return;
    const padding = DISPLAY_PADDING * glyphSize;
    const x = margins.left + (mathAlign === "center" ? (room.width - box.width) / 2 : 0);
    this.#writeRow(box.ascent + padding, box.descent + padding, (baselineAt) => {
      this.#placeMath(box, id, this.#word++, x, baselineAt(x), this.pages.at(-1)!);
    });
  }

  /**
   * Moves down until a row with this ascent and descent fits, then draws it. Plain text
   * passes zeros: it always fits a line. On lined paper, every baseline is a rule.
   */
  #writeRow(ascent: number, descent: number, draw: (baselineAt: (x: number) => number) => void): void {
    const { linePitch, glyphSize, margins, page } = this.#options;
    const makeRoom = (): void => {
      const lines = Math.max(0, (ascent - this.#room) / linePitch);
      this.#advance(isLined(this.#options) ? Math.ceil(lines - 1e-6) : lines);
    };
    makeRoom();
    const bottom = margins.top + this.#line * linePitch + descent;
    const overflows = descent > TEXT_DESCENT * glyphSize && bottom > page.height - margins.bottom + TEXT_DESCENT * glyphSize;
    if (this.#line > this.#linesPerPage - 1 + 1e-6 || (overflows && this.pages.at(-1)!.items.length > 0)) {
      this.#addPage();
      makeRoom();
    }
    draw(this.#baseline());
    this.#line++;
    this.#row++;
    this.#room = linePitch - Math.max(descent, TEXT_DESCENT * glyphSize);
    // Text does not ask for room itself, so a deep formula above it has to leave enough.
    const lacking = descent > TEXT_DESCENT * glyphSize ? (TEXT_ASCENT * glyphSize - this.#room) / linePitch : 0;
    if (lacking > 0) this.#advance(isLined(this.#options) ? Math.ceil(lacking - 1e-6) : lacking);
  }

  /** The hand drifts slowly off the rule: a slight slope plus a shallow wave. */
  #baseline(): (x: number) => number {
    const { seed, variation, margins, linePitch, glyphSize, page } = this.#options;
    const rng = createRng(seed, `line/${this.#lineCount++}`);
    const drift = variation.baseline * (isLined(this.#options) ? LINED_DRIFT : 1);
    const slope = rng.gaussian(0.0022 * drift);
    const wave = rng.gaussian(0.05 * drift) * glyphSize;
    const phase = rng.range(0, 2 * Math.PI);
    const baseline = margins.top + this.#line * linePitch;
    const startX = page.width - margins.right;
    return (x) => baseline + (x - startX) * slope + wave * Math.sin(phase + x / 70);
  }

  #writePart({ bidi, words, right }: Line, baselineAt: (x: number) => number, page = this.pages.at(-1)!): void {
    const first = words[0]?.pieces[0];
    const last = words.at(-1)?.pieces.at(-1);
    if (!first || !last) return;
    const pieces = new Map<number, { piece: ShapedPiece; word: number }>();
    const gaps = new Map<number, number>();
    words.forEach((word, i) => {
      // The space character just before a word carries its gap.
      if (i > 0) gaps.set(bidi.text.lastIndexOf(" ", word.pieces[0]!.index), word.gap);
      for (const piece of word.pieces) pieces.set(piece.index, { piece, word: this.#word });
      this.#word++;
    });
    let x = right - lineWidth(words);
    for (const index of visualOrder(bidi, first.index, last.index + last.length)) {
      x += gaps.get(index) ?? 0;
      const entry = pieces.get(index);
      if (!entry) continue;
      const { piece, word } = entry;
      if (piece.kind === "glyph") page.items.push(this.#place(piece.glyph, piece.id, word, x, baselineAt(x)));
      if (piece.kind === "math") this.#placeMath(piece.box, piece.id, word, x, baselineAt(x), page);
      x += piece.advance;
    }
  }

  /** A formula moves as a whole: its parts must not drift apart. */
  #placeMath(box: MathBox, mathId: string, word: number, x: number, y: number, { items }: ScenePage): void {
    for (const [i, part] of box.parts.entries()) {
      const id = `${mathId}/p${i}`;
      if (part.kind === "glyph") {
        items.push(this.#place(part.glyph, id, word, x + part.x, y + part.y));
        continue;
      }
      const { name, strokes, penWidth, opacity } = part;
      const transform: Matrix = [1, 0, 0, 1, x + part.x, y + part.y];
      items.push({ kind: "glyph", id, char: name, variantId: DRAWN, word, line: this.#row, strokes, transform, penWidth, opacity });
    }
  }

  #place(glyph: WrittenGlyph, id: string, word: number, x: number, baseline: number): GlyphItem | PlaceholderItem {
    const { char, variant, scale, advance, penWidth, opacity } = glyph;
    const y = baseline + glyph.dy;
    const common = { id, char, word, line: this.#row };
    if (!variant) {
      const inset = 0.1 * scale;
      return { ...common, kind: "placeholder", box: { minX: x + inset, minY: y - scale, maxX: x + advance - inset, maxY: y } };
    }
    const centred = x + (advance - variant.advance * scale) / 2;
    const transform = glyphMatrix(glyph, centred, y, variant.advance / 2);
    return { ...common, kind: "glyph", variantId: variant.id, strokes: variant.strokes, transform, penWidth, opacity };
  }

  #addPage(): void {
    const { width, height } = this.#options.page;
    this.pages.push({ width, height, background: pageBackground(this.#options), items: [] });
    this.#line = 0;
    this.#row = 0;
    this.#room = Math.min(this.#options.linePitch, this.#options.margins.top);
  }
}

/** Shear, then rotate around the middle of the baseline, then scale and move. */
function glyphMatrix({ scale, slant, rotation }: WrittenGlyph, x: number, y: number, middle: number): Matrix {
  const cos = Math.cos(rotation) * scale;
  const sin = Math.sin(rotation) * scale;
  const shear = -Math.tan(slant); // y is down, so this leans the top to the right
  return [cos, sin, cos * shear - sin, sin * shear + cos, x + middle * (scale - cos), y - middle * sin];
}

/** Rules run exactly through the baselines and fill the whole page. */
function pageBackground({ background, backgroundImage, page, margins, linePitch }: LayoutOptions): PageBackground {
  if (background === "image" && backgroundImage) {
    return { kind: "image", image: PAPER_ID, box: coverBox(backgroundImage, page) };
  }
  if (background === "blank" || background === "image") return { kind: "blank" };
  const top = background === "grid" ? margins.top % linePitch : margins.top;
  return { kind: background, top, spacing: linePitch };
}

/** The smallest centred box with the picture's proportions that leaves no part of the page bare. */
function coverBox(image: { width: number; height: number }, page: { width: number; height: number }): Box {
  const scale = Math.max(page.width / image.width, page.height / image.height);
  const minX = (page.width - image.width * scale) / 2;
  const minY = (page.height - image.height * scale) / 2;
  return { minX, minY, maxX: minX + image.width * scale, maxY: minY + image.height * scale };
}
