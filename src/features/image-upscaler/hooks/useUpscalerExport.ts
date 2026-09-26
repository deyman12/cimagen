import { useState } from "react";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import { getTimestamp, upscaleImage } from "../lib/index.js";
import type { UpscalerModelEntry, UpscalerSettings } from "../lib/index.js";

interface UseUpscalerExportParams {
  imageSrc: string | null;
  selectedModel: UpscalerModelEntry | null;
  settings: UpscalerSettings;
  onError: (message: string | null) => void;
}

export default function useUpscalerExport({
  imageSrc,
  selectedModel,
  settings,
  onError,
}: UseUpscalerExportParams) {
  const [exportingFormats, setExportingFormats] = useState<
    Record<string, boolean>
  >({});

  const exportUpscaledImage = async (format: string): Promise<void> => {
    if (!imageSrc || !selectedModel || exportingFormats[format]) return;

    setExportingFormats((current) => ({ ...current, [format]: true }));
    onError(null);

    try {
      const result = await upscaleImage(imageSrc, {
        ...settings,
        modelId: selectedModel.id,
      });
      await downloadCanvas(
        result.canvas,
        `upscale_${getTimestamp()}`,
        // NOTE: format strings come from UPSCALE_EXPORT_FORMATS (png/jpg/webp),
        // which match the shared ImageFormat union; the cast preserves behavior.
        format as ImageFormat,
        format === "webp" ? 0.92 : 0.95,
      );
    } catch (error: unknown) {
      console.error(error);
      const message = (error as { message?: string } | null)?.message;
      onError(message || "Failed to export upscaled image.");
    } finally {
      setExportingFormats((current) => ({ ...current, [format]: false }));
    }
  };

  return {
    exportUpscaledImage,
    exportingFormats,
  };
}
