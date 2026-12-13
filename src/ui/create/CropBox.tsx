import { useState, type PointerEvent } from "react";
import { cropBetween, type Crop } from "../../core/document/crop";
import type { ImageAsset } from "../../core/layout/scene";
import { useAssetUrl } from "../components/useAssetUrl";

interface Props {
  image: ImageAsset;
  crop: Crop;
  onCrop(crop: Crop): void;
}

type Corner = readonly [x: number, y: number];

/** Shows the whole picture; dragging over it marks the part to keep. */
export function CropBox({ image, crop, onCrop }: Props) {
  const url = useAssetUrl(image);
  const [drag, setDrag] = useState<{ from: Corner; to: Corner } | null>(null);
  const cornerAt = (e: PointerEvent): Corner => {
    const box = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height];
  };
  const shown = (drag && cropBetween(drag.from, drag.to)) ?? crop;
  const percent = (value: number): string => `${value * 100}%`;
  return (
    <div
      className="crop-box"
      style={{ aspectRatio: `${image.width} / ${image.height}` }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({ from: cornerAt(e), to: cornerAt(e) });
      }}
      onPointerMove={(e) => {
        if (drag) setDrag({ from: drag.from, to: cornerAt(e) });
      }}
      onPointerUp={(e) => {
        const next = drag && cropBetween(drag.from, cornerAt(e));
        setDrag(null);
        if (next) onCrop(next);
      }}
      onPointerCancel={() => setDrag(null)}
    >
      {url && <img src={url} alt="השאלה שהועלתה" draggable={false} />}
      <div
        className="crop-frame"
        style={{ left: percent(shown.x), top: percent(shown.y), width: percent(shown.width), height: percent(shown.height) }}
      />
    </div>
  );
}
