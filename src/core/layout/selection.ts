import { growBox, itemBox, unionBox } from "../geometry/sceneBox";
import type { HandwritingProfile } from "../handwriting/types";
import type { Box } from "../types";
import { patchEdit, type Edits } from "./edits";
import { QUESTION_ID, isWithin, itemKind } from "./itemId";
import { DRAWN, type GlyphItem, type Scene, type ScenePage, type SceneItem } from "./scene";

/** How far from an item, in points, a click still hits it. */
const REACH = 3;

const itemsWithin = (items: readonly SceneItem[], id: string): SceneItem[] =>
  items.filter((item) => itemKind(item.id) !== null && isWithin(item.id, id));

/** The id of the character (or picture) at a point of the page, preferring the one whose middle is nearest. */
export function hitTest({ items }: ScenePage, x: number, y: number): string | null {
  let best: string | null = null;
  let least = Infinity;
  for (const item of items) {
    const kind = itemKind(item.id);
    if (kind === null) continue;
    const { minX, minY, maxX, maxY } = growBox(itemBox(item), kind === "image" ? 0 : REACH);
    if (x < minX || x > maxX || y < minY || y > maxY) continue;
    // Writing lies on top of the picture.
    const distance = kind === "image" ? Number.MAX_VALUE : Math.hypot(x - (minX + maxX) / 2, y - (minY + maxY) / 2);
    if (distance < least) {
      best = item.id;
      least = distance;
    }
  }
  return best;
}

/** What the item takes up on this page, or null if it is not on it. Marks around it do not count. */
export function selectionBox({ items }: ScenePage, id: string): Box | null {
  return itemsWithin(items, id).reduce<Box | null>((box, item) => unionBox(itemBox(item), box ?? undefined), null);
}

/** The characters of the item in reading order; words are separated by spaces. */
export function selectionText(scene: Scene, id: string): string {
  const written = scene.pages
    .flatMap(({ items }) => itemsWithin(items, id))
    .filter((item) => item.kind === "placeholder" || (item.kind === "glyph" && item.variantId !== DRAWN))
    .map((item) => ({ char: item.kind === "glyph" || item.kind === "placeholder" ? item.char : "", ...place(item.id) }))
    .sort((a, b) => a.word.localeCompare(b.word, "en", { numeric: true }) || a.at - b.at);
  return written.map(({ char, word }, i) => (i > 0 && written[i - 1]!.word !== word ? ` ${char}` : char)).join("");
}

/** "b3/w2/m1/p4" is part 4 at place 1 of word "b3/w2"; a label comes before the words, as L sorts before w. */
function place(id: string): { word: string; at: number } {
  const [block, word = "", ...rest] = id.split("/");
  const [at = 0, part = 0] = rest.map((step) => Number(step.slice(1)));
  return { word: `${block}/${word}`, at: at * 1000 + part };
}

const swappable = (scene: Scene, profile: HandwritingProfile, id: string): GlyphItem[] =>
  scene.pages
    .flatMap(({ items }) => itemsWithin(items, id))
    .filter((item) => item.kind === "glyph")
    .filter((item) => (profile.glyphs[item.char]?.length ?? 0) > 1 && item.variantId !== DRAWN);

/** Whether some character of the item can be written in another way. */
export const canSwapVariant = (scene: Scene, profile: HandwritingProfile, id: string): boolean =>
  id !== QUESTION_ID && swappable(scene, profile, id).length > 0;

/** Gives every character of the item its next variant. */
export const swapVariants = (edits: Edits, scene: Scene, profile: HandwritingProfile, id: string): Edits =>
  swappable(scene, profile, id).reduce((result, { id: glyph, char, variantId }) => {
    const variants = profile.glyphs[char]!;
    const next = variants[(variants.findIndex((v) => v.id === variantId) + 1) % variants.length]!;
    return patchEdit(result, glyph, { variant: next.id });
  }, edits);
