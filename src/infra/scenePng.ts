import { toSvgPath } from "../core/handwriting/render";
import { pageRules, RULE_COLOR, RULE_WIDTH } from "../core/layout/rules";
import { glyphOutlines, paintOrder, type ImageAsset, type Scene, type ScenePage } from "../core/layout/scene";
import type { Box, Rgb } from "../core/types";

export const cssColor = (rgb: Rgb): string => `rgb(${rgb.map((c) => Math.round(c * 255)).join(", ")})`;

/** Pixels per PDF point: 200 dpi. */
const PNG_SCALE = 200 / 72;

/** One PNG per page, drawn from the same scene as the preview and the PDF. */
export async function createScenePngs(scene: Scene): Promise<Blob[]> {
  const images = new Map<string, ImageBitmap>();
  try {
    for (const [id, asset] of Object.entries(scene.images)) images.set(id, await decode(asset));
    const blobs: Blob[] = [];
    for (const page of scene.pages) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(page.width * PNG_SCALE);
      canvas.height = Math.round(page.height * PNG_SCALE);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is not available");
      context.scale(canvas.width / page.width, canvas.height / page.height);
      drawScenePage(context, page, scene.ink, images);
      blobs.push(await toPng(canvas));
    }
    return blobs;
  } finally {
    images.forEach((image) => image.close());
  }
}

const decode = ({ data, mime }: ImageAsset): Promise<ImageBitmap> => createImageBitmap(new Blob([data], { type: mime }));

const toPng = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG encoding failed"))), "image/png"),
  );

/** Draws a page in PDF points; the caller sets the scale. Missing characters are left out, as in the PDF. */
export function drawScenePage(
  context: CanvasRenderingContext2D,
  page: ScenePage,
  ink: Rgb,
  images: ReadonlyMap<string, CanvasImageSource>,
): void {
  const { background, items, width, height } = page;
  const drawImage = (id: string, { minX, minY, maxX, maxY }: Box): void =>
    context.drawImage(images.get(id)!, minX, minY, maxX - minX, maxY - minY);

  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  if (background.kind === "image") drawImage(background.image, background.box);
  context.strokeStyle = cssColor(RULE_COLOR);
  context.lineWidth = RULE_WIDTH;
  context.beginPath();
  for (const { x1, y1, x2, y2 } of pageRules(page)) {
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
  }
  context.stroke();
  for (const item of paintOrder(items)) {
    if (item.kind === "image") {
      const { minX, minY, maxX, maxY } = item.box;
      // No rules may show through a transparent picture.
      context.fillStyle = "#fff";
      context.fillRect(minX, minY, maxX - minX, maxY - minY);
      drawImage(item.image, item.box);
    }
    if (item.kind !== "glyph" && item.kind !== "highlight") continue;
    context.fillStyle = cssColor(item.kind === "highlight" ? item.color : ink);
    context.globalAlpha = item.opacity;
    context.fill(new Path2D(toSvgPath(glyphOutlines(item))));
    context.globalAlpha = 1;
  }
}
