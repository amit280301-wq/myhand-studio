import { useEffect, useRef, useState, type PointerEvent } from "react";
import { strokeOutline } from "../../core/geometry/outline";
import { normalizeStrokes, pressureFromSpeed, type Guides } from "../../core/handwriting/normalize";
import { DEFAULT_PEN_WIDTH, toSvgPath } from "../../core/handwriting/render";
import type { GlyphVariant, Stroke } from "../../core/handwriting/types";
import type { Point, SamplePoint } from "../../core/types";

const WIDTH = 520;
const HEIGHT = 290;
const GUIDES: Guides = { baselineY: 196, xHeight: 88 };

const outline = (stroke: Stroke): string =>
  toSvgPath([strokeOutline(stroke.map(([x, y, p]): Point => [x, y, p]), DEFAULT_PEN_WIDTH * GUIDES.xHeight)]);

/** Drawing surface for one character: pen (with pressure), touch or mouse. */
export function CapturePad({ char, onSave }: { char: string; onSave(variant: GlyphVariant): void }) {
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [live, setLive] = useState<Stroke | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const pen = useRef<{ pointerId: number; hasPressure: boolean; raw: Stroke } | null>(null);

  const sample = (event: { clientX: number; clientY: number; pressure: number; timeStamp: number }): SamplePoint => {
    const toDrawing = svg.current!.getScreenCTM()!.inverse();
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(toDrawing);
    return [x, y, event.pressure, event.timeStamp];
  };
  const shown = (): Stroke => {
    const { raw, hasPressure } = pen.current!;
    return hasPressure ? [...raw] : pressureFromSpeed(raw, GUIDES.xHeight);
  };

  const down = (event: PointerEvent<SVGSVGElement>): void => {
    // One pointer at a time, so a resting palm does not draw.
    if (pen.current || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pen.current = { pointerId: event.pointerId, hasPressure: event.pointerType === "pen", raw: [sample(event)] };
    setLive(shown());
  };
  const move = (event: PointerEvent<SVGSVGElement>): void => {
    if (pen.current?.pointerId !== event.pointerId) return;
    const coalesced = event.nativeEvent.getCoalescedEvents?.() ?? [];
    pen.current.raw.push(...(coalesced.length > 0 ? coalesced : [event.nativeEvent]).map(sample));
    setLive(shown());
  };
  const up = (event: PointerEvent<SVGSVGElement>): void => {
    if (pen.current?.pointerId !== event.pointerId) return;
    const stroke = shown();
    pen.current = null;
    setLive(null);
    setStrokes((previous) => [...previous, stroke]);
  };
  const cancel = (event: PointerEvent<SVGSVGElement>): void => {
    if (pen.current?.pointerId !== event.pointerId) return;
    pen.current = null;
    setLive(null);
  };

  const undo = (): void => setStrokes((previous) => previous.slice(0, -1));
  const clear = (): void => setStrokes([]);
  const save = (): void => {
    const variant = normalizeStrokes(strokes, GUIDES, { id: crypto.randomUUID(), source: "pad" });
    if (!variant) return;
    onSave(variant);
    clear();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement;
      if (target.closest("input, select, textarea")) return;
      if (event.code === "KeyZ" && (event.ctrlKey || event.metaKey)) undo();
      else if (event.key === "Escape") clear();
      else if (event.key === "Enter" && !target.closest("button")) save();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const isEmpty = strokes.length === 0;
  const { baselineY, xHeight } = GUIDES;
  return (
    <div className="pad">
      <div className="pad-head">
        <h2>
          כתיבת <bdi className="pad-char">{char}</bdi>
        </h2>
        <p>כתבו בין שני הקווים. אותיות גבוהות עולות מעל הקו, וסופיות יורדות מתחתיו.</p>
      </div>
      <svg
        ref={svg}
        className="pad-surface"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`משטח כתיבה לתו ${char}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
      >
        <line className="guide" x1={0} x2={WIDTH} y1={baselineY - xHeight} y2={baselineY - xHeight} />
        <line className="guide guide-base" x1={0} x2={WIDTH} y1={baselineY} y2={baselineY} />
        {strokes.map((stroke, i) => (
          <path key={i} d={outline(stroke)} />
        ))}
        {live && <path d={outline(live)} />}
      </svg>
      <div className="pad-actions">
        <button className="primary" disabled={isEmpty} onClick={save}>שמירת גרסה</button>
        <button disabled={isEmpty} onClick={undo}>ביטול קו אחרון</button>
        <button disabled={isEmpty} onClick={clear}>ניקוי</button>
        <span className="hint">
          <kbd>Enter</kbd> שמירה · <kbd>Ctrl+Z</kbd> ביטול · <kbd>Esc</kbd> ניקוי
        </span>
      </div>
    </div>
  );
}
