import { useState, type PointerEvent } from "react";
import { cropBetween, type Crop } from "../../core/document/crop";
import type { ImageAsset } from "../../core/layout/scene";
import { useAssetUrl } from "../components/useAssetUrl";

interface Props {
  image: ImageAsset;
  /** The part that is marked; null marks nothing. */
  crop: Crop | null;
  /** Shows a whole page, large enough to read. */
  large?: boolean;
  onCrop(crop: Crop): void;
}

type Corner = readonly [x: number, y: number];

/** Shows the whole picture; dragging over it marks the part to keep. */
export function CropBox({ image, crop, large = false, onCrop }: Props) {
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
      className={large ? "crop-box crop-box-large" : "crop-box"}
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
      {url && <img src={url} alt={large ? "עמוד מתוך הקובץ" : "השאלה שהועלתה"} draggable={false} />}
      {shown && (
        <div
          className="crop-frame"
          style={{ left: percent(shown.x), top: percent(shown.y), width: percent(shown.width), height: percent(shown.height) }}
        />
      )}
    </div>
  );
}
