import { useEffect, useState } from "react";
import type { ImageAsset } from "../../core/layout/scene";

/** An object URL for the picture, released when it is no longer shown. */
export function useAssetUrl(asset: ImageAsset | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!asset) return setUrl(null);
    const next = URL.createObjectURL(new Blob([asset.data], { type: asset.mime }));
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [asset]);
  return url;
}
