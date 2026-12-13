import { cropPixels, type Crop } from "../core/document/crop";
import type { ImageAsset } from "../core/layout/scene";
import { createCanvas, readFirstPage } from "./sheetFiles";

/** Loads an image file or the first page of a PDF. Photos stay JPEG, the rest becomes PNG. */
export async function readImageAsset(file: File): Promise<ImageAsset> {
  return encode(await readFirstPage(file), file.type === "image/jpeg" ? "image/jpeg" : "image/png");
}

/** Loads a page both as a picture to show and as pixels to measure. */
export async function readReferencePage(file: File): Promise<{ asset: ImageAsset; pixels: ImageData }> {
  const canvas = await readFirstPage(file);
  const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
  return { asset: await encode(canvas, "image/jpeg"), pixels };
}

export async function cropAsset(asset: ImageAsset, crop: Crop): Promise<ImageAsset> {
  const { x, y, width, height } = cropPixels(crop, asset);
  if (width === asset.width && height === asset.height) return asset;
  const bitmap = await createImageBitmap(new Blob([asset.data], { type: asset.mime }));
  const { canvas, context } = createCanvas(width, height);
  context.drawImage(bitmap, -x, -y);
  bitmap.close();
  return encode(canvas, asset.mime);
}

async function encode(canvas: HTMLCanvasElement, mime: ImageAsset["mime"]): Promise<ImageAsset> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.9));
  if (!blob) throw new Error("Image encoding failed");
  return { mime, data: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
}
