import type { Stroke } from "../handwriting/types";
import { mirroredAt, resolveBidi, visualOrder } from "../layout/bidi";
import type { Hand, Shaper } from "../layout/shape";
import type { Rng } from "../random/prng";
import type { AtomClass, Delimiter, MathNode } from "./ast";
import { compose, emptyBox, type MathBox } from "./box";
import { barStroke, delimiterStrokes, delimiterWidth, radicalStroke, rectangleStrokes } from "./strokes";

/** All lengths here are in glyph units (x-heights) and scale with the text size. */
const SCRIPT_SCALE = 0.68;
const MIN_SCALE = 0.46;
const INLINE_FRACTION_SCALE = 0.78;
/** Height of the fraction bar and the middle of + and = above the baseline. */
const AXIS = 0.55;
const SPACE_AROUND: Readonly<Record<AtomClass, number>> = { ord: 0, op: 0.12, bin: 0.2, rel: 0.38, open: 0, close: 0, punct: 0 };
const SPACE_AFTER_PUNCT = 0.3;
const TEXT_SPACE = 0.6;
/** Between a boxed result and its rectangle. */
const BOX_PADDING = { x: 0.55, y: 0.42 };
/** Between the rectangle and what stands beside it. */
const BOX_BEARING = 0.3;

interface Style {
  /** Points per glyph unit. */
  size: number;
  /** Large operators and fractions, limits above and below. */
  display: boolean;
  script: boolean;
}

export interface MathOptions {
  shaper: Shaper;
  /** Points per glyph unit. */
  size: number;
  penWidth: number;
  /** Strength of the wobble in drawn strokes, 0..2. */
  wobble: number;
  display: boolean;
  /** When set, the rows of a formula made of aligned lines are whole multiples of this apart. */
  rowPitch: number | null;
}

/** Turns a formula into positioned glyphs and drawn strokes. The result depends only on the input and `rng`. */
export function layoutMath(node: MathNode, options: MathOptions, rng: Rng): MathBox {
  return new MathLayout(options, rng).outer(node);
}

class MathLayout {
  readonly #options: MathOptions;
  readonly #rng: Rng;
  readonly #hand: Hand;

  constructor(options: MathOptions, rng: Rng) {
    this.#options = options;
    this.#rng = rng;
    this.#hand = options.shaper.hand(rng);
  }

  outer(node: MathNode): MathBox {
    const { size, display, rowPitch } = this.#options;
    const style: Style = { size, display, script: false };
    // Aligned lines are written like lines of text: each on its own rule, the first one on the baseline.
    if (display && node.kind === "grid" && node.align === "relation") return this.#grid(node, style, rowPitch, true);
    return this.#node(node, style);
  }

  #node(node: MathNode, style: Style): MathBox {
    switch (node.kind) {
      case "symbol": return this.#glyph(node.char, style);
      case "text": return this.#text(node.text, style);
      case "name": return this.#text(node.text, style);
      case "unknown": return this.#text(node.command.slice(1), style);
      case "bigop": return this.#bigOperator(node.char, style);
      case "row": return this.#row(node.body, style);
      case "frac": return this.#fraction(node.num, node.den, style);
      case "sqrt": return this.#root(node.body, node.index, style);
      case "boxed": return this.#boxed(node.body, style);
      case "scripts": return this.#scripts(node, style);
      case "fence": return this.#fence(node.left, node.right, this.#node(node.body, style), style);
      case "grid": return this.#grid(node, style, null, false);
      case "space": return emptyBox(node.width * style.size);
      case "dots": return this.#dots(node.direction, style);
    }
  }

  /** Formulas read from left to right, so commas are English ones, also in Hebrew words inside them. */
  #glyph(char: string, style: Style, mirrored: string | null = null): MathBox {
    const glyph = this.#options.shaper.write(char, this.#rng, this.#hand, { size: style.size / this.#options.size, mirrored });
    const { variant, scale, advance } = glyph;
    return {
      width: advance,
      ascent: variant ? -variant.box.minY * scale : scale,
      descent: variant ? variant.box.maxY * scale : 0,
      parts: [{ kind: "glyph", x: 0, y: 0, glyph }],
    };
  }

  /** Words in reading order, so Hebrew inside a formula still runs from right to left. */
  #text(text: string, style: Style): MathBox {
    const hebrew = /[\u0590-\u05ff]/.test(text);
    // Spaces at the ends separate the words from the formula, so they keep their side.
    const [, before = "", words = "", after = ""] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? [];
    const bidi = hebrew ? resolveBidi(words) : null;
    const source = bidi?.text ?? words;
    const order = bidi ? visualOrder(bidi, 0, source.length) : [...source].map((_, i) => i);
    const boxes = order.flatMap((i): MathBox[] => {
      const char = source[i]!;
      if (/\s/.test(char)) return [emptyBox(TEXT_SPACE * style.size)];
      if (/\p{Cf}/u.test(char)) return [];
      return [this.#glyph(char, style, bidi && mirroredAt(bidi, i, char))];
    });
    const edge = (spaces: string): MathBox => emptyBox(spaces === "" ? 0 : TEXT_SPACE * style.size);
    return sideBySide([edge(before), ...boxes, edge(after)]);
  }

  #row(body: readonly MathNode[], style: Style): MathBox {
    const placed: { box: MathBox; x: number; y: number }[] = [];
    let x = 0;
    let previous: AtomClass | null = null;
    for (const [i, node] of body.entries()) {
      if (node.kind === "space") {
        x += node.width * style.size;
        continue;
      }
      let cls = atomClass(node);
      const next = body.slice(i + 1).find((n) => n.kind !== "space");
      // "-" in "= -1" or at either end is a sign, not an operation.
      if (cls === "bin" && (previous === null || !["ord", "close"].includes(previous) || !next)) cls = "ord";
      if (previous !== null) x += spaceBetween(previous, cls) * style.size * (style.script ? 0.3 : 1);
      const box = this.#node(node, style);
      placed.push({ box, x, y: 0 });
      x += box.width;
      previous = cls;
    }
    return compose(placed, Math.max(0, x));
  }

  #fraction(num: MathNode, den: MathNode, style: Style): MathBox {
    const inner = style.display ? { ...style, display: false } : this.#shrink(style, INLINE_FRACTION_SCALE);
    const top = this.#node(num, inner);
    const bottom = this.#node(den, inner);
    const { size } = style;
    const overhang = 0.12 * size;
    const bearing = 0.14 * size;
    const bar = Math.max(top.width, bottom.width, 0.5 * size) + 2 * overhang;
    const gap = (style.display ? 0.32 : 0.24) * size;
    const axis = -AXIS * size;
    const centered = (box: MathBox): number => bearing + (bar - box.width) / 2;
    return compose(
      [
        { box: top, x: centered(top), y: axis - gap - top.descent },
        { box: this.#stroke("frac", [barStroke(bar, this.#rng, this.#options.wobble)], style), x: bearing, y: axis },
        { box: bottom, x: centered(bottom), y: axis + gap + bottom.ascent },
      ],
      bar + 2 * bearing,
    );
  }

  #root(body: MathNode, index: MathNode | null, style: Style): MathBox {
    const { size } = style;
    const content = this.#node(body, { ...style, display: false });
    const ascent = Math.max(content.ascent, size) + 0.24 * size;
    const descent = Math.max(content.descent, 0) + 0.06 * size;
    const tick = Math.min(1.2 * size, 0.5 * size + 0.14 * (ascent + descent));
    const degree = index ? this.#node(index, this.#shrink(style, 0.55)) : emptyBox();
    // The index sits on the short arm, left of the long stroke.
    const start = Math.max(0, degree.width - tick * 0.5);
    const armTop = descent - (ascent + descent) * 0.5;
    const sign = radicalStroke(tick, content.width + 0.08 * size, ascent, descent, this.#rng, this.#wobble(style));
    return compose(
      [
        { box: degree, x: start + tick * 0.5 - degree.width, y: armTop - 0.14 * size - degree.descent },
        { box: this.#stroke("√", [sign], style), x: start, y: 0 },
        { box: content, x: start + tick, y: 0 },
      ],
      start + tick + content.width + 0.22 * size,
    );
  }

  #boxed(body: MathNode, style: Style): MathBox {
    const { size } = style;
    const content = this.#node(body, style);
    const above = Math.max(content.ascent, size) + BOX_PADDING.y * size;
    const below = Math.max(content.descent, 0) + BOX_PADDING.y * size;
    const width = Math.max(content.width, 0.5 * size) + 2 * BOX_PADDING.x * size;
    const bearing = BOX_BEARING * size;
    const strokes = rectangleStrokes(width, above + below, size, this.#rng, this.#options.wobble);
    return compose(
      [
        { box: content, x: bearing + (width - content.width) / 2, y: 0 },
        { box: this.#stroke("boxed", strokes, style), x: bearing, y: -above },
      ],
      width + 2 * bearing,
    );
  }

  #bigOperator(char: string, style: Style): MathBox {
    const { size } = style;
    const plain = this.#glyph(char, style);
    const integral = char === "∫";
    const height = (integral ? (style.display ? 3.4 : 2.4) : style.display ? 2.6 : 1.8) * size;
    // Sized by its own ink, since everyone writes these at a different size.
    const factor = Math.min(3, Math.max(0.5, height / Math.max(0.1, plain.ascent + plain.descent)));
    const box = scaleGlyphs(plain, factor);
    return compose([{ box, x: 0, y: (box.ascent - box.descent) / 2 - AXIS * size }], box.width);
  }

  #scripts({ base, sup, sub }: Extract<MathNode, { kind: "scripts" }>, style: Style): MathBox {
    const { size } = style;
    const nucleus = this.#node(base, style);
    const inner: Style = { ...this.#shrink(style, SCRIPT_SCALE), script: true };
    const above = sup && this.#node(sup, inner);
    const below = sub && this.#node(sub, inner);
    const operator = base.kind === "bigop" || base.kind === "name" ? base : null;
    if (operator?.limits && style.display) return limitsAround(nucleus, above, below, size);

    const tall = operator?.kind === "bigop" || ["boxed", "fence", "frac", "grid", "sqrt"].includes(base.kind);
    const gap = 0.14 * size;
    let up = above ? Math.max((tall ? 0.95 : 0.8) * size, nucleus.ascent - (tall ? 0.45 : 0.6) * size, above.descent + 0.6 * size) : 0;
    let down = below ? Math.max(0.36 * size, nucleus.descent + (tall ? 0 : 0.12) * size, below.ascent - 0.62 * size) : 0;
    if (above && below) {
      const overlap = gap - (up - above.descent - (below.ascent - down));
      if (overlap > 0) {
        up += overlap / 2;
        down += overlap / 2;
      }
    }
    // A pen does not leave the printed side bearing between a letter and its index.
    const tuck = nucleus.parts.length > 0 ? 0.04 * size : 0;
    const x = nucleus.width - tuck;
    // The foot of ∫ leans left, away from its lower limit.
    const subX = operator?.kind === "bigop" && operator.char === "∫" ? x - 0.3 * size : x;
    return compose([
      { box: nucleus, x: 0, y: 0 },
      ...(above ? [{ box: above, x, y: -up }] : []),
      ...(below ? [{ box: below, x: subX, y: down }] : []),
    ]);
  }

  #fence(left: Delimiter, right: Delimiter, body: MathBox, style: Style): MathBox {
    const { size } = style;
    // Reaches equally far above and below the axis, and is never smaller than a written bracket.
    const reach = Math.max(0.82 * size, body.ascent - AXIS * size, body.descent + AXIS * size) + 0.12 * size;
    const placed: { box: MathBox; x: number; y: number }[] = [];
    let x = 0;
    const add = (delimiter: Delimiter): void => {
      if (delimiter === "") return;
      const height = 2 * reach;
      const width = delimiterWidth(delimiter, height, size);
      const strokes = delimiterStrokes(delimiter, width, height, this.#rng, this.#wobble(style));
      placed.push({ box: this.#stroke(delimiter, strokes, style), x: x + 0.12 * size, y: -AXIS * size - reach });
      x += width + 0.24 * size;
    };
    add(left);
    placed.push({ box: body, x, y: 0 });
    x += body.width;
    add(right);
    return compose(placed, x);
  }

  /**
   * Rows and columns. `firstRow` puts the baseline on the first row instead of centring
   * the grid on the axis; `pitch` makes row distances whole multiples of it.
   */
  #grid({ align, rows }: Extract<MathNode, { kind: "grid" }>, style: Style, pitch: number | null, firstRow: boolean): MathBox {
    const { size } = style;
    const relation = align === "relation";
    const inner = relation ? style : { ...style, display: false };
    const cells = rows.map((row) => row.map((cell) => this.#node(cell, inner)));
    const columns = Math.max(...cells.map((row) => row.length));
    const widths = Array.from({ length: columns }, (_, c) => Math.max(...cells.map((row) => row[c]?.width ?? 0)));
    // In aligned equations, columns alternate right- and left-aligned and meet at the relation.
    const columnGap = (c: number): number => (c === 0 ? 0 : (relation ? (c % 2 === 1 ? 0.3 : 1.6) : 0.85) * size);
    const starts = widths.map((_, c) => widths.slice(0, c).reduce((sum, w) => sum + w, 0) + widths.slice(0, c + 1).reduce((sum, __, i) => sum + columnGap(i), 0));

    const rowGap = (relation ? 0.6 : 0.5) * size;
    const ascents = cells.map((row) => Math.max(1.3 * size, ...row.map((box) => box.ascent)));
    const descents = cells.map((row) => Math.max(0.1 * size, ...row.map((box) => box.descent)));
    const baselines: number[] = [0];
    for (let r = 1; r < cells.length; r++) {
      const needed = descents[r - 1]! + rowGap + ascents[r]!;
      const step = pitch === null ? needed : pitch * Math.max(1, Math.ceil(needed / pitch - 0.02));
      baselines.push(baselines[r - 1]! + step);
    }
    const middle = (baselines.at(-1)! + descents.at(-1)! - ascents[0]!) / 2;
    const shift = firstRow ? 0 : -AXIS * size - middle;

    const placed = cells.flatMap((row, r) =>
      row.map((box, c) => {
        const free = widths[c]! - box.width;
        const inset = align === "center" ? free / 2 : relation && c % 2 === 0 ? free : 0;
        return { box, x: starts[c]! + inset, y: baselines[r]! + shift };
      }),
    );
    return compose(placed, starts.at(-1)! + widths.at(-1)!);
  }

  #dots(direction: "vertical" | "diagonal", style: Style): MathBox {
    const { size } = style;
    return compose(
      [0, 1, 2].map((i) => ({
        box: this.#glyph(".", style),
        x: direction === "vertical" ? 0 : i * 0.36 * size,
        y: (i * 0.45 - 1) * size,
      })),
    );
  }

  /** Wraps strokes given in points; the box is the ink, without side bearings. */
  #stroke(name: string, strokes: Stroke[], style: Style): MathBox {
    const points = strokes.flat();
    const part = {
      kind: "stroke" as const, x: 0, y: 0, name, strokes,
      penWidth: this.#options.penWidth * penFactor(style.size / this.#options.size),
      opacity: this.#hand.opacity,
    };
    return {
      width: Math.max(...points.map(([x]) => x)),
      ascent: -Math.min(...points.map(([, y]) => y)),
      descent: Math.max(...points.map(([, y]) => y)),
      parts: [part],
    };
  }

  #wobble(style: Style): number {
    return 0.028 * style.size * this.#options.wobble;
  }

  /** Scripts of scripts stop getting smaller where they would become unreadable. */
  #shrink(style: Style, factor: number): Style {
    const least = Math.min(style.size, MIN_SCALE * this.#options.size);
    return { ...style, display: false, size: Math.max(style.size * factor, least) };
  }
}

/** Small writing is done with the same pen, pressed a little less. */
export const penFactor = (scale: number): number => Math.min(1, Math.max(0.7, scale ** 0.4));

function scaleGlyphs(box: MathBox, k: number): MathBox {
  return {
    width: box.width * k,
    ascent: box.ascent * k,
    descent: box.descent * k,
    parts: box.parts.map((part) =>
      part.kind === "glyph" ? { ...part, glyph: { ...part.glyph, scale: part.glyph.scale * k, advance: part.glyph.advance * k } } : part,
    ),
  };
}

function sideBySide(boxes: readonly MathBox[]): MathBox {
  let x = 0;
  const placed = boxes.map((box) => {
    const at = { box, x, y: 0 };
    x += box.width;
    return at;
  });
  return compose(placed, x);
}

/** Limits centred above and below an operator. */
function limitsAround(base: MathBox, above: MathBox | null, below: MathBox | null, size: number): MathBox {
  const width = Math.max(base.width, above?.width ?? 0, below?.width ?? 0);
  const gap = 0.2 * size;
  const centered = (box: MathBox): number => (width - box.width) / 2;
  return compose(
    [
      { box: base, x: centered(base), y: 0 },
      ...(above ? [{ box: above, x: centered(above), y: -base.ascent - gap - above.descent }] : []),
      ...(below ? [{ box: below, x: centered(below), y: Math.max(0, base.descent) + gap + below.ascent }] : []),
    ],
    width,
  );
}

function atomClass(node: MathNode): AtomClass {
  switch (node.kind) {
    case "symbol": return node.cls;
    case "name": case "bigop": return "op";
    case "scripts": return atomClass(node.base);
    default: return "ord";
  }
}

function spaceBetween(left: AtomClass, right: AtomClass): number {
  if (left === "punct") return SPACE_AFTER_PUNCT;
  if (left === "open" || right === "close" || right === "punct") return 0;
  // Nothing between an operator's name and its bracket: "log(x)".
  if (left === "op" && right === "open") return 0;
  return Math.max(SPACE_AROUND[left], SPACE_AROUND[right]);
}
