import JSZip from "jszip";
import { exportCanvasToBlob } from "../../../shared/lib/exportImage.js";
import { scaleCanvas } from "./editorLayerUtils.js";
import { exportWatermarkedCanvas } from "./watermarkRenderer.js";
import type {
  WatermarkBatchOptions,
  WatermarkLayer,
  WatermarkRenderOptions,
} from "./watermarkTypes.js";

export async function exportBatchWatermark(
  files: File[],
  layers: WatermarkLayer[],
  options: WatermarkBatchOptions = {},
): Promise<Blob> {
  const zip = new JSZip();

  for (const file of files) {
    // NOTE: the renderer ignores the option keys it does not know, matching the
    // original pass-through behavior. `scale` is *not* one it looks at — it
    // sizes the exported artifact, so it is applied to the finished composite.
    const composite = await exportWatermarkedCanvas(
      file,
      layers,
      options as WatermarkRenderOptions,
    );
    const blob = await exportCanvasToBlob(
      scaleCanvas(composite, options.scale || 1),
      options.format || "png",
      options.quality || 0.92,
    );
    const extension = options.format || "png";
    const baseName = (file.name || "image").replace(/\.[^.]+$/, "");
    zip.file(`${options.prefix || "watermark"}_${baseName}.${extension}`, blob);
  }

  return zip.generateAsync({ type: "blob" });
}
