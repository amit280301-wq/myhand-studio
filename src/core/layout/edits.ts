import { itemBox, unionBox } from "../geometry/sceneBox";
import type { Box } from "../types";
import { isWithin, itemKind, lineage } from "./itemId";
import type { Matrix, SceneItem } from "./scene";

export type LabelMark = "none" | "circle" | "underline";

/** What the user changed about one item (a character, word, formula, block or the picture of a question). */
export interface ItemEdit {
  /** Shift in points. */
  dx?: number;
  dy?: number;
  /** Relative to the normal size; around the middle of the item. */
  scale?: number;
  /** Characters only: the id of the variant to use. */
  variant?: string;
  /** How often the item was written anew; a local change of seed. */
  regen?: number;
  highlight?: boolean;
  /** Section labels only; overrides the setting of the document. */
  mark?: LabelMark;
}

/** By item id, see `itemId.ts`. Ids that are not in the text are ignored. */
export type Edits = Readonly<Record<string, ItemEdit>>;

/** Changes one item's edit. Values that do nothing are not kept. */
export function patchEdit(edits: Edits, id: string, patch: ItemEdit): Edits {
  const { variant, regen, highlight, mark, ...move }: ItemEdit = { ...edits[id], ...patch };
  const [dx, dy, scale] = [move.dx, move.dy, move.scale].map((value) => value && Math.round(value * 1e4) / 1e4);
  const edit: ItemEdit = {
    ...(dx && { dx }),
    ...(dy && { dy }),
    ...(scale !== undefined && scale !== 1 && { scale }),
    ...(variant !== undefined && { variant }),
    ...(regen && { regen }),
    ...(highlight && { highlight }),
    ...(mark !== undefined && { mark }),
  };
  const { [id]: _, ...rest } = edits;
  return Object.keys(edit).length > 0 ? { ...rest, [id]: edit } : rest;
}

const SCALE_LIMITS = [0.25, 3] as const;

/** Moves an item by a distance on the page and resizes it, on top of what was done before. */
export function moveItem(edits: Edits, id: string, { dx = 0, dy = 0, scale: factor = 1 }: ItemEdit): Edits {
  const before = edits[id] ?? {};
  // Shifts are measured inside the items around it, which may be resized themselves.
  const around = lineage(id).slice(0, -1).reduce((product, owner) => product * (edits[owner]?.scale ?? 1), 1);
  const scale = Math.min(SCALE_LIMITS[1], Math.max(SCALE_LIMITS[0], (before.scale ?? 1) * factor));
  return patchEdit(edits, id, { dx: (before.dx ?? 0) + dx / around, dy: (before.dy ?? 0) + dy / around, scale });
}

/** Forgets the edits of an item and of everything in it. */
export const resetEdits = (edits: Edits, id: string): Edits =>
  Object.fromEntries(Object.entries(edits).filter(([key]) => !isWithin(key, id)));

/** Writes the item anew. Variants chosen by hand inside it make way; positions stay. */
export function regenerate(edits: Edits, id: string): Edits {
  let next = edits;
  for (const key of Object.keys(edits)) if (isWithin(key, id)) next = patchEdit(next, key, { variant: undefined });
  return patchEdit(next, id, { regen: (edits[id]?.regen ?? 0) + 1 });
}

/** Scales by `k`, then shifts. */
export interface Similarity {
  k: number;
  x: number;
  y: number;
}

export const similarityAround = ([cx, cy]: readonly [number, number], { dx = 0, dy = 0, scale = 1 }: ItemEdit): Similarity => ({
  k: scale,
  x: cx * (1 - scale) + dx,
  y: cy * (1 - scale) + dy,
});

export const boxCenter = ({ minX, minY, maxX, maxY }: Box): readonly [number, number] => [(minX + maxX) / 2, (minY + maxY) / 2];

const isMove = ({ dx, dy, scale }: ItemEdit): boolean => dx !== undefined || dy !== undefined || scale !== undefined;

/**
 * Moves and resizes the items of one page. Inner edits apply first, so a word that was
 * moved stays at its place in a paragraph that moves too. Pictures are placed by the layout.
 */
export function applyMoves(items: readonly SceneItem[], edits: Edits): SceneItem[] {
  const moves = new Map(Object.entries(edits).filter(([id, edit]) => itemKind(id) !== "image" && isMove(edit)));
  if (moves.size === 0) return [...items];
  const boxes = new Map<string, Box>();
  const moved = (item: SceneItem): string[] => lineage(item.id).filter((id) => moves.has(id)).reverse();
  for (const item of items) {
    for (const id of moved(item)) boxes.set(id, unionBox(itemBox(item), boxes.get(id)));
  }
  return items.map((item) =>
    moved(item).reduce((result, id) => transformItem(result, similarityAround(boxCenter(boxes.get(id)!), moves.get(id)!)), item),
  );
}

function transformItem(item: SceneItem, { k, x, y }: Similarity): SceneItem {
  if (item.kind === "image" || item.kind === "placeholder") {
    const { minX, minY, maxX, maxY } = item.box;
    return { ...item, box: { minX: k * minX + x, minY: k * minY + y, maxX: k * maxX + x, maxY: k * maxY + y } };
  }
  const [a, b, c, d, e, f] = item.transform;
  const transform: Matrix = [k * a, k * b, k * c, k * d, k * e + x, k * f + y];
  return { ...item, transform, penWidth: item.penWidth * k };
}
