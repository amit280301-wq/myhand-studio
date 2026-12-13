import { memo, useMemo } from "react";
import { toSvgPath, variantOutlines } from "../../core/handwriting/render";
import type { GlyphVariant } from "../../core/handwriting/types";

const SCALE = 20;
/** Vertical extent shown, in glyph units: room for lamed above and final letters below. */
const ASCENT = 2;
const DESCENT = 0.9;

/** A variant as it will be written, on a faint baseline. */
export const GlyphView = memo(function GlyphView({ variant, baseline = true }: { variant: GlyphVariant; baseline?: boolean }) {
  const path = useMemo(() => toSvgPath(variantOutlines(variant, { x: 0, baselineY: 0, scale: SCALE })), [variant]);
  const width = Math.max(variant.advance, 1.6) * SCALE;
  const left = (variant.advance * SCALE - width) / 2;
  return (
    <svg className="glyph" viewBox={`${left} ${-ASCENT * SCALE} ${width} ${(ASCENT + DESCENT) * SCALE}`} aria-hidden="true">
      {baseline && <line className="glyph-baseline" x1={left} x2={left + width} y1={0} y2={0} />}
      <path d={path} />
    </svg>
  );
});
