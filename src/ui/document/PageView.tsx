import { memo, useMemo, type ReactNode, type SVGProps } from "react";
import { toSvgPath } from "../../core/handwriting/render";
import type { Similarity } from "../../core/layout/edits";
import { isWithin } from "../../core/layout/itemId";
import { pageRules, RULE_COLOR, RULE_WIDTH } from "../../core/layout/rules";
import { glyphOutlines, paintOrder, type ImageAsset, type SceneItem, type ScenePage } from "../../core/layout/scene";
import type { Box, Rgb } from "../../core/types";
import { cssColor } from "../../infra/scenePng";
import { useAssetUrl } from "../components/useAssetUrl";

/** An item that is being dragged, and how far it has come. */
export interface LiveMove extends Similarity {
  id: string;
}

interface Props {
  page: ScenePage;
  ink: Rgb;
  images: Readonly<Record<string, ImageAsset>>;
  label: string;
  live?: LiveMove | null;
  svgProps?: SVGProps<SVGSVGElement>;
  /** Drawn over the page. */
  children?: ReactNode;
}

/** One A4 page of the scene; the viewBox is in PDF points. */
export const PageView = memo(function PageView({ page, ink, images, label, live = null, svgProps, children }: Props) {
  const { width, height, items, background } = page;
  return (
    <svg className="a4-page" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} {...svgProps}>
      {background.kind === "image" ? (
        <SceneImage asset={images[background.image]!} box={background.box} />
      ) : (
        <path
          d={pageRules(page).map(({ x1, y1, x2, y2 }) => `M${x1} ${y1}L${x2} ${y2}`).join("")}
          stroke={cssColor(RULE_COLOR)}
          strokeWidth={RULE_WIDTH}
        />
      )}
      <g fill={cssColor(ink)}>
        <Items items={items} images={images} live={live} />
      </g>
      {children}
    </svg>
  );
});

const Items = memo(function Items({ items, images, live }: { items: readonly SceneItem[]; images: Props["images"]; live: LiveMove | null }) {
  // Outlines take time; a drag only changes the transforms.
  const drawn = useMemo(
    () =>
      paintOrder(items).map((item) => ({
        item,
        path: item.kind === "glyph" || item.kind === "highlight" ? toSvgPath(glyphOutlines(item)) : "",
      })),
    [items],
  );
  return drawn.map(({ item, path }) => {
    const { id } = item;
    const transform = live && isWithin(id, live.id) ? `translate(${live.x} ${live.y}) scale(${live.k})` : undefined;
    if (item.kind === "image") {
      const { minX, minY, maxX, maxY } = item.box;
      // No rules may show through a transparent picture.
      return (
        <g key={id} transform={transform}>
          <rect x={minX} y={minY} width={maxX - minX} height={maxY - minY} fill="#fff" />
          <SceneImage id={id} asset={images[item.image]!} box={item.box} />
        </g>
      );
    }
    if (item.kind === "placeholder") {
      const { minX, minY, maxX, maxY } = item.box;
      return (
        <rect key={id} data-item-id={id} className="missing-glyph" x={minX} y={minY} width={maxX - minX} height={maxY - minY} transform={transform}>
          <title>{`חסר: ${item.char}`}</title>
        </rect>
      );
    }
    const fill = item.kind === "highlight" ? cssColor(item.color) : undefined;
    return <path key={`${item.kind}/${id}`} data-item-id={id} d={path} fill={fill} opacity={+item.opacity.toFixed(3)} transform={transform} />;
  });
});

function SceneImage({ id, asset, box }: { id?: string; asset: ImageAsset; box: Box }) {
  const url = useAssetUrl(asset);
  if (!url) return null;
  return (
    <image
      data-item-id={id}
      href={url}
      x={box.minX}
      y={box.minY}
      width={box.maxX - box.minX}
      height={box.maxY - box.minY}
      preserveAspectRatio="none"
    />
  );
}
