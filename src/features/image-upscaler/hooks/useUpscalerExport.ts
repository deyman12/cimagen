import { useMemo, useState } from "react";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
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

  const flight = useExportSingleFlight();

  const isAnyExporting = useMemo(
    () => Object.values(exportingFormats).some(Boolean),
    [exportingFormats],
  );

  const exportUpscaledImage = async (format: string): Promise<void> => {
    // Single-flight: each export re-runs the full-resolution upscale (~200 s
    // of GPU inference for a 12 MP photo on desktop). Two concurrent exports
    // contend on the single TFJS backend and both finish together — pure
    // wasted work. Match the background-remover's global export guard.
    if (!imageSrc || !selectedModel || isAnyExporting) return;
    // `isAnyExporting` is state, so a second click inside the same task still
    // reads `false`; the ref guard closes that window (B13).
    if (!flight.tryBegin()) return;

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
      flight.end();
      setExportingFormats((current) => ({ ...current, [format]: false }));
    }
  };

  return {
    exportUpscaledImage,
    exportingFormats,
    isAnyExporting,
  };
}
