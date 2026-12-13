import { memo, useMemo } from "react";
import { toSvgPath } from "../../core/handwriting/render";
import { pageRules, RULE_COLOR, RULE_WIDTH } from "../../core/layout/rules";
import { glyphOutlines, type ImageAsset, type ScenePage } from "../../core/layout/scene";
import type { Box, Rgb } from "../../core/types";
import { cssColor } from "../../infra/scenePng";
import { useAssetUrl } from "../components/useAssetUrl";

interface Props {
  page: ScenePage;
  ink: Rgb;
  images: Readonly<Record<string, ImageAsset>>;
  label: string;
}

/** One A4 page of the scene; the viewBox is in PDF points. */
export const PageView = memo(function PageView({ page, ink, images, label }: Props) {
  const { width, height, items, background } = page;
  const glyphs = useMemo(
    () =>
      items.map((item) => {
        if (item.kind === "glyph") {
          return <path key={item.id} d={toSvgPath(glyphOutlines(item))} opacity={+item.opacity.toFixed(3)} />;
        }
        if (item.kind === "image") return <SceneImage key={item.id} asset={images[item.image]!} box={item.box} />;
        const { minX, minY, maxX, maxY } = item.box;
        return (
          <rect key={item.id} className="missing-glyph" x={minX} y={minY} width={maxX - minX} height={maxY - minY}>
            <title>{`חסר: ${item.char}`}</title>
          </rect>
        );
      }),
    [items, images],
  );
  return (
    <svg className="a4-page" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      {background.kind === "image" ? (
        <SceneImage asset={images[background.image]!} box={background.box} />
      ) : (
        <path
          d={pageRules(page).map(({ x1, y1, x2, y2 }) => `M${x1} ${y1}L${x2} ${y2}`).join("")}
          stroke={cssColor(RULE_COLOR)}
          strokeWidth={RULE_WIDTH}
        />
      )}
      <g fill={cssColor(ink)}>{glyphs}</g>
    </svg>
  );
});

function SceneImage({ asset, box }: { asset: ImageAsset; box: Box }) {
  const url = useAssetUrl(asset);
  if (!url) return null;
  return (
    <image
      href={url}
      x={box.minX}
      y={box.minY}
      width={box.maxX - box.minX}
      height={box.maxY - box.minY}
      preserveAspectRatio="none"
    />
  );
}
