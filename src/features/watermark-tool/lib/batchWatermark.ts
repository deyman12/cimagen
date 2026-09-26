import JSZip from "jszip";
import { exportCanvasToBlob } from "../../../shared/lib/exportImage.js";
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
    // NOTE: batch options carry only format/quality/prefix; the renderer
    // ignores unknown keys, matching the original pass-through behavior.
    const canvas = await exportWatermarkedCanvas(
      file,
      layers,
      options as WatermarkRenderOptions,
    );
    const blob = await exportCanvasToBlob(
      canvas,
      options.format || "png",
      options.quality || 0.92,
    );
    const extension = options.format || "png";
    const baseName = (file.name || "image").replace(/\.[^.]+$/, "");
    zip.file(`${options.prefix || "watermark"}_${baseName}.${extension}`, blob);
  }

  return zip.generateAsync({ type: "blob" });
}
