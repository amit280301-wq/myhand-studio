import { memo, useMemo } from "react";
import { toSvgPath } from "../../core/handwriting/render";
import { glyphOutlines, type PageBackground, type ScenePage } from "../../core/layout/scene";
import type { Rgb } from "../../core/types";

const cssColor = (rgb: Rgb): string => `rgb(${rgb.map((c) => Math.round(c * 255)).join(" ")})`;

/** One A4 page of the scene; the viewBox is in PDF points. */
export const PageView = memo(function PageView({ page, ink, label }: { page: ScenePage; ink: Rgb; label: string }) {
  const { width, height, items, background } = page;
  const glyphs = useMemo(
    () =>
      items.map((item) => {
        if (item.kind === "glyph") {
          return <path key={item.id} d={toSvgPath(glyphOutlines(item))} opacity={+item.opacity.toFixed(3)} />;
        }
        const { minX, minY, maxX, maxY } = item.box;
        return (
          <rect key={item.id} className="missing-glyph" x={minX} y={minY} width={maxX - minX} height={maxY - minY}>
            <title>{`חסר: ${item.char}`}</title>
          </rect>
        );
      }),
    [items],
  );
  return (
    <svg className="a4-page" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <path className="page-rules" d={rulesPath(background, width, height)} />
      <g fill={cssColor(ink)}>{glyphs}</g>
    </svg>
  );
});

function rulesPath(background: PageBackground, width: number, height: number): string {
  if (background.kind === "blank") return "";
  const { top, spacing } = background;
  let d = "";
  for (let y = top; y < height; y += spacing) d += `M0 ${y.toFixed(2)}H${width}`;
  if (background.kind === "grid") {
    for (let x = spacing / 2; x < width; x += spacing) d += `M${x.toFixed(2)} 0V${height}`;
  }
  return d;
}
