import { growBox, itemBox, unionBox } from "../geometry/sceneBox";
import type { XY } from "../geometry/spline";
import type { Stroke } from "../handwriting/types";
import { penStroke } from "../math/strokes";
import { createRng, type Rng } from "../random/prng";
import type { Box, Rgb } from "../types";
import { patchEdit, type Edits, type LabelMark } from "./edits";
import { isLabel, isWithin, itemKind, lineage, randomKey } from "./itemId";
import type { LayoutOptions } from "./options";
import { DRAWN, type GlyphItem, type HighlightItem, type Matrix, type PlaceholderItem, type SceneItem } from "./scene";

/** As in the owner's submissions: pure yellow that lets the paper through. */
export const HIGHLIGHT_COLOR: Rgb = [1, 1, 0];
export const HIGHLIGHT_OPACITY = 0.42;

/** Width of the marker in glyph units; taller items get several sweeps. */
const MARKER_WIDTH = 2.3;
/** Distance between sweeps, as a share of the marker's width: they overlap. */
const SWEEP_STEP = 0.8;

type Written = GlyphItem | PlaceholderItem;

export const labelMark = ({ edits, labelMark }: Pick<LayoutOptions, "edits" | "labelMark">, label: string): LabelMark =>
  edits[label]?.mark ?? labelMark;

/** Adds marker strokes and label marks around what is written on one page. They are drawn where the items ended up. */
export function addMarks(items: readonly SceneItem[], options: LayoutOptions): SceneItem[] {
  const highlights: HighlightItem[] = [];
  const marks: GlyphItem[] = [];
  const labels = new Map<string, Written[]>();
  const lines = new Map<string, Written[]>();
  const add = (groups: Map<string, Written[]>, key: string, item: Written): void => void groups.set(key, [...(groups.get(key) ?? []), item]);
  for (const item of items) {
    if ((item.kind !== "glyph" && item.kind !== "placeholder") || itemKind(item.id) === null) continue;
    const owners = lineage(item.id);
    const label = owners.find(isLabel);
    if (label && labelMark(options, label) !== "none") add(labels, label, item);
    // Two markers on top of each other would be darker.
    const highlighted = highlightOwner(options.edits, item.id);
    if (highlighted) add(lines, `${highlighted}/h${item.line}`, item);
  }
  for (const [id, line] of lines) highlights.push(highlight(id, groupBox(line), options));
  for (const [id, label] of labels) marks.push(drawMark(id, label, options));
  return [...highlights, ...items, ...marks];
}

/** The item whose marker stroke covers `id`: itself or something around it. */
export const highlightOwner = (edits: Edits, id: string): string | undefined => lineage(id).find((owner) => edits[owner]?.highlight);

/** Removes the marker that covers `id`, or else marks all of it. */
export function toggleHighlight(edits: Edits, id: string): Edits {
  const owner = highlightOwner(edits, id);
  if (owner) return patchEdit(edits, owner, { highlight: false });
  const inner = Object.keys(edits).filter((key) => isWithin(key, id));
  return patchEdit(inner.reduce((result, key) => patchEdit(result, key, { highlight: false }), edits), id, { highlight: true });
}

const groupBox = (items: readonly SceneItem[]): Box => items.map(itemBox).reduce((a, b) => unionBox(a, b));

const wobbleOf = ({ variation }: LayoutOptions): number => Math.min(2, (variation.slant + variation.baseline) / 2);

const at = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y];

function highlight(id: string, box: Box, options: LayoutOptions): HighlightItem {
  const { glyphSize, seed } = options;
  const rng = createRng(seed, `marks/${randomKey(id)}`);
  const height = box.maxY - box.minY;
  const penWidth = Math.min(MARKER_WIDTH * glyphSize, Math.max(1.1 * glyphSize, height * 1.05));
  const sweeps = Math.max(1, Math.ceil((height - penWidth) / (penWidth * SWEEP_STEP) - 0.25) + 1);
  const step = sweeps === 1 ? 0 : Math.max(0, height - penWidth * 0.85) / (sweeps - 1);
  const middle = (box.minY + box.maxY) / 2;
  // The round ends of the marker stick out a little.
  const overlap = penWidth * 0.3;
  const length = Math.max(0.5, box.maxX - box.minX - 2 * overlap);
  const wobble = 0.04 * glyphSize * wobbleOf(options);
  const strokes = Array.from({ length: sweeps }, (_, i): Stroke => {
    const y = (i - (sweeps - 1) / 2) * step;
    return flatPressure(penStroke([[[-length / 2, y], [0, y], [length / 2, y]]], rng, Math.min(wobble, length / 8)));
  });
  const transform = at((box.minX + box.maxX) / 2, middle);
  return { kind: "highlight", id, strokes, transform, penWidth, color: HIGHLIGHT_COLOR, opacity: HIGHLIGHT_OPACITY };
}

/** A marker is equally wide everywhere. */
const flatPressure = (stroke: Stroke): Stroke => stroke.map(([x, y, , t]) => [x, y, 0.5, t]);

function drawMark(label: string, written: readonly Written[], options: LayoutOptions): GlyphItem {
  const { glyphSize, seed, penWidth } = options;
  const rng = createRng(seed, `marks/${randomKey(label)}`);
  const shape = labelMark(options, label) === "circle" ? "circle" : "underline";
  const box = groupBox(written);
  const wobble = 0.06 * glyphSize * wobbleOf(options);
  const stroke = shape === "circle" ? circle(box, glyphSize, rng, wobble) : underline(box, glyphSize, rng, wobble);
  const { word, line } = written[0]!;
  const common = { variantId: DRAWN, strokes: [stroke], penWidth, opacity: 0.92 };
  return { kind: "glyph", id: `${label}/mark`, char: shape, word, line, transform: at((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2), ...common };
}

/** Once around and a little further, not quite meeting the start. */
function circle(box: Box, size: number, rng: Rng, wobble: number): Stroke {
  const { minX, minY, maxX, maxY } = growBox(box, 0.38 * size);
  const rx = Math.max((maxX - minX) / 2, (maxY - minY) * 0.42);
  const ry = Math.max((maxY - minY) / 2, rx * 0.8);
  const start = -Math.PI / 2 + rng.range(0.1, 0.5);
  const turn = 2 * Math.PI + rng.range(0.15, 0.4);
  const points = Array.from({ length: 11 }, (_, i): XY => {
    const angle = start - (turn * i) / 10;
    const grow = 1 + 0.05 * (i / 10);
    return [rx * grow * Math.cos(angle), ry * grow * Math.sin(angle)];
  });
  return penStroke([points], rng, wobble);
}

function underline(box: Box, size: number, rng: Rng, wobble: number): Stroke {
  const half = (box.maxX - box.minX) / 2 + 0.15 * size;
  const y = (box.maxY - box.minY) / 2 + 0.28 * size;
  const tilt = rng.gaussian(0.3 * wobble);
  return penStroke([[[half, y - tilt], [0, y], [-half, y + tilt]]], rng, wobble * 0.6);
}
