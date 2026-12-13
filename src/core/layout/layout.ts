import type { HandwritingProfile } from "../handwriting/types";
import { shrinkToFit, type MathBox } from "../math/box";
import { createRng } from "../random/prng";
import type { Box } from "../types";
import { visualOrder, type BidiText } from "./bidi";
import { parseBlocks } from "./blocks";
import { parseParagraph } from "./inlineMath";
import { DEFAULT_OPTIONS, isLined, type LayoutOptions } from "./options";
import { DRAWN, type LayoutWarning, type Matrix, type PageBackground, type Scene, type SceneItem, type ScenePage } from "./scene";
import { Shaper, type ShapedPiece, type ShapedWord, type WrittenGlyph } from "./shape";
import { wrapWords } from "./wrap";

/** Space between a section label and its text, in glyph units. */
const LABEL_GAP = 0.8;

/** Room above the first baseline under a picture, in glyph units: tall letters plus some air. */
const ASCENT = 2.2;
/** Least distance of a picture from the top of the page, in points. */
const MIN_IMAGE_TOP = 14;
/** What a line of text takes up above and below its baseline, in glyph units, when it meets a tall formula. */
const TEXT_ASCENT = 1.75;
const TEXT_DESCENT = 0.4;
/** Air above and below a formula on its own lines, in glyph units. */
const DISPLAY_PADDING = 0.3;
/** How much less the hand drifts on lined paper, where it follows the rule. */
const LINED_DRIFT = 0.3;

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
  const rowPitch = isLined(options) ? options.linePitch : null;
  blocks.forEach((block, i) => {
    if (block.kind === "gap") return writer.skipLine();
    if (i > 0 && blocks[i - 1]!.kind !== "gap") writer.spaceParagraph();
    if (block.kind === "display") return writer.writeDisplay(shaper.display(block.source, `${i}`, rowPitch));
    let indent = 0;
    let labelLine: Line | null = null;
    if (block.kind === "section") {
      const label = parseParagraph(block.label);
      const words = shaper.shape(label, `${i}/label`, width);
      indent = Math.min(width / 2, Math.max(options.sectionIndent, lineWidth(words) + LABEL_GAP * glyphSize));
      labelLine = { bidi: label.bidi, words, right };
    }
    const paragraph = parseParagraph(block.text);
    const words = shaper.shape(paragraph, `${i}`, width - indent);
    const ranges = wrapWords(words.map((w) => w.width), words.map((w) => w.gap), width - indent);
    const lines = ranges.map(({ start, end }): Line => ({ bidi: paragraph.bidi, words: words.slice(start, end), right: right - indent }));
    if (labelLine) writer.writeLine(lines[0] ? [labelLine, lines[0]] : [labelLine]);
    lines.slice(labelLine ? 1 : 0).forEach((line) => writer.writeLine([line]));
  });

  const warnings = (kind: LayoutWarning["kind"], counts: ReadonlyMap<string, number>): LayoutWarning[] =>
    [...counts].map(([char, count]) => ({ kind, char, count }));
  return {
    ink: options.ink,
    images: sceneImages(options),
    pages: writer.pages,
    warnings: [...warnings("missing-glyph", shaper.missing), ...warnings("unknown-command", shaper.unknownCommands)],
  };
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
    this.#room = margins.top + this.#line * linePitch - maxY;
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
  writeDisplay(formula: MathBox): void {
    const { page, margins, linePitch, glyphSize, mathAlign } = this.#options;
    const room = { width: page.width - margins.left - margins.right, height: page.height - margins.top - margins.bottom };
    const box = shrinkToFit(formula, room.width, Math.max(linePitch, room.height - linePitch));
    if (box.parts.length === 0) return;
    const padding = DISPLAY_PADDING * glyphSize;
    const x = margins.left + (mathAlign === "center" ? (room.width - box.width) / 2 : 0);
    this.#writeRow(box.ascent + padding, box.descent + padding, (baselineAt) => {
      this.#placeMath(box, this.#word++, x, baselineAt(x));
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

  #writePart({ bidi, words, right }: Line, baselineAt: (x: number) => number): void {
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
      if (piece.kind === "glyph") this.pages.at(-1)!.items.push(this.#place(piece.glyph, word, x, baselineAt(x)));
      if (piece.kind === "math") this.#placeMath(piece.box, word, x, baselineAt(x));
      x += piece.advance;
    }
  }

  /** A formula moves as a whole: its parts must not drift apart. */
  #placeMath(box: MathBox, word: number, x: number, y: number): void {
    const { items } = this.pages.at(-1)!;
    for (const part of box.parts) {
      if (part.kind === "glyph") {
        items.push(this.#place(part.glyph, word, x + part.x, y + part.y));
        continue;
      }
      const { name, strokes, penWidth, opacity } = part;
      const transform: Matrix = [1, 0, 0, 1, x + part.x, y + part.y];
      const id = `g${this.#item++}`;
      items.push({ kind: "glyph", id, char: name, variantId: DRAWN, word, line: this.#row, strokes, transform, penWidth, opacity });
    }
  }

  #place(glyph: WrittenGlyph, word: number, x: number, baseline: number): SceneItem {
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
