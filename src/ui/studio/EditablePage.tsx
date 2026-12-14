import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { growBox } from "../../core/geometry/sceneBox";
import { boxCenter, similarityAround, type ItemEdit, type Similarity } from "../../core/layout/edits";
import { defaultTarget, itemKind } from "../../core/layout/itemId";
import type { ImageAsset, ScenePage } from "../../core/layout/scene";
import { hitTest, selectionBox } from "../../core/layout/selection";
import type { Box, Rgb } from "../../core/types";
import { PageView, type LiveMove } from "../document/PageView";

export interface Selection {
  /** What is selected. */
  id: string;
  /** The character that was clicked, inside `id`. */
  leaf: string;
}

interface Props {
  page: ScenePage;
  ink: Rgb;
  images: Readonly<Record<string, ImageAsset>>;
  label: string;
  selection: Selection | null;
  onSelect(selection: Selection | null): void;
  /** Adds to the item's place and multiplies its size. Without it, words can only be selected. */
  onMove?(id: string, move: ItemEdit): void;
}

type Pair = readonly [x: number, y: number];

interface Drag {
  mode: "move" | "resize";
  id: string;
  box: Box;
  from: Pair;
  to: Pair;
  /** False until the pointer has gone further than a click's jitter. */
  moved: boolean;
  /** Whether the item was already selected when the drag began. */
  again: boolean;
  /** The drag is over; it stays visible until the page has been laid out again. */
  page: ScenePage;
  done: boolean;
}

/** Around the selected item, in points. */
const PADDING = 2.5;
const HANDLE = 8;
/** In points. */
const CLICK_JITTER = 2;
const ARROWS: Readonly<Record<string, Pair>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** A page on which items can be selected and, with `onMove`, dragged and resized. Nothing changes in the document until the pointer is released. */
export function EditablePage({ page, ink, images, label, selection, onSelect, onMove }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [stored, setDrag] = useState<Drag | null>(null);
  const drag = stored?.page === page ? stored : null;

  const pointOf = ({ clientX, clientY }: { clientX: number; clientY: number }): Pair => {
    const { left, top, width, height } = svg.current!.getBoundingClientRect();
    return [((clientX - left) / width) * page.width, ((clientY - top) / height) * page.height];
  };
  const select = (leaf: string | null): string | null => {
    const id = leaf && defaultTarget(leaf);
    onSelect(id && leaf ? { id, leaf } : null);
    return id;
  };
  const selected = selection && selectionBox(page, selection.id);

  const begin = (event: PointerEvent<SVGSVGElement>): void => {
    if (event.button !== 0) return;
    const from = pointOf(event);
    if (!onMove) return void select(hitTest(page, ...from));
    const start = (mode: Drag["mode"], id: string, box: Box, again: boolean): void => {
      svg.current!.setPointerCapture(event.pointerId);
      setDrag({ mode, id, box, from, to: from, moved: false, again, page, done: false });
    };
    if (selection && selected) {
      if ((event.target as Element).hasAttribute("data-handle")) return start("resize", selection.id, selected, true);
      if (contains(growBox(selected, PADDING), from)) return start("move", selection.id, selected, true);
    }
    const id = select(hitTest(page, ...from));
    if (id) start("move", id, selectionBox(page, id)!, false);
  };
  const follow = (event: PointerEvent<SVGSVGElement>): void => {
    if (!drag || drag.done) return;
    const to = pointOf(event);
    const moved = drag.moved || Math.hypot(to[0] - drag.from[0], to[1] - drag.from[1]) > CLICK_JITTER;
    setDrag({ ...drag, to, moved });
  };
  const end = (): void => {
    if (!drag || drag.done) return;
    if (drag.moved) {
      setDrag({ ...drag, done: true });
      onMove?.(drag.id, moveOf(drag));
      return;
    }
    setDrag(null);
    // A click inside a selected paragraph goes on to the word in it.
    const leaf = drag.again && drag.mode === "move" ? hitTest(page, ...drag.from) : null;
    if (leaf) select(leaf);
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!selection || !onMove) return;
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    onMove(selection.id, { dx: arrow[0] * step, dy: arrow[1] * step });
  };

  const live: LiveMove | null = drag?.moved ? { id: drag.id, ...similarityAround(anchorOf(drag), moveOf(drag)) } : null;
  const frame = selected && growBox(live ? transformed(selected, live) : selected, PADDING);
  return (
    <PageView
      page={page}
      ink={ink}
      images={images}
      label={label}
      live={live}
      svgProps={{
        ref: svg,
        className: "a4-page editable-page",
        role: "application",
        tabIndex: 0,
        onPointerDown: begin,
        onPointerMove: follow,
        onPointerUp: end,
        onPointerCancel: () => setDrag(null),
        onDoubleClick: (event) => {
          if (!onMove) return;
          const leaf = hitTest(page, ...pointOf(event));
          if (leaf) onSelect({ id: leaf, leaf });
        },
        onKeyDown,
      }}
    >
      {frame && (
        <g className="selection">
          <rect className="selection-box" x={frame.minX} y={frame.minY} width={frame.maxX - frame.minX} height={frame.maxY - frame.minY} rx={2} />
          {onMove && (
            <rect className="selection-handle" data-handle x={frame.minX - HANDLE / 2} y={frame.maxY - HANDLE / 2} width={HANDLE} height={HANDLE} rx={2}>
              <title>גרירה לשינוי גודל</title>
            </rect>
          )}
        </g>
      )}
    </PageView>
  );
}

const contains = ({ minX, minY, maxX, maxY }: Box, [x, y]: Pair): boolean => x >= minX && x <= maxX && y >= minY && y <= maxY;

/** The point that stays in place while resizing, as in the layout. */
const anchorOf = ({ id, box }: Drag): Pair => (itemKind(id) === "image" ? [boxCenter(box)[0], box.minY] : boxCenter(box));

function moveOf(drag: Drag): ItemEdit {
  const { mode, box, from, to, page } = drag;
  if (mode === "resize") {
    const [x, y] = anchorOf(drag);
    const distance = ([px, py]: Pair): number => Math.hypot(px - x, py - y);
    return { scale: Math.max(0.1, distance(to) / Math.max(1, distance(from))) };
  }
  // Items stay on the page, where they can be found again.
  const within = (shift: number, min: number, max: number, size: number): number =>
    Math.max(Math.min(0, -min), Math.min(Math.max(0, size - max), shift));
  return { dx: within(to[0] - from[0], box.minX, box.maxX, page.width), dy: within(to[1] - from[1], box.minY, box.maxY, page.height) };
}

const transformed = ({ minX, minY, maxX, maxY }: Box, { k, x, y }: Similarity): Box => ({
  minX: k * minX + x,
  minY: k * minY + y,
  maxX: k * maxX + x,
  maxY: k * maxY + y,
});
