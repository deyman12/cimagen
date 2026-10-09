import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import usePerFormatExportFlag from "../../../shared/hooks/usePerFormatExportFlag.js";
import {
  getTimestamp,
  loadImageElement,
} from "../lib/backgroundRemovalHelpers.js";
import { removeBackground } from "../lib/removalPipeline.js";
import type { BackgroundRemovalSettings } from "../lib/backgroundRemovalConstants.js";

export type BackgroundRemovalExportParams = {
  imageSrc: string | null;
  backgroundImageSrc: string | null;
  settings: BackgroundRemovalSettings;
  selectedModelId: string | null | undefined;
  onError: (message: string | null) => void;
};

export default function useBackgroundRemovalExport({
  imageSrc,
  backgroundImageSrc,
  settings,
  selectedModelId,
  onError,
}: BackgroundRemovalExportParams) {
  const { exportingFormats, beginExport, endExport } =
    usePerFormatExportFlag<ImageFormat>();
  const isAnyExporting = Object.values(exportingFormats).some(
    (flag) => flag === true,
  );
  const flight = useExportSingleFlight();

  const exportImage = async (format: ImageFormat): Promise<void> => {
    if (!imageSrc || isAnyExporting) return;
    // The per-format state flag commits only after this handler returns, so a
    // second click in the same task passes this check too (B13).
    if (!flight.tryBegin()) return;

    beginExport(format);
    onError(null);

    try {
      const backgroundImage =
        settings.backgroundMode === "image" && backgroundImageSrc
          ? await loadImageElement(
              backgroundImageSrc,
              "Failed to load replacement background.",
            )
          : null;

      const exportResult = await removeBackground(imageSrc, {
        ...settings,
        modelId: selectedModelId,
        backgroundImage,
      });

      await downloadCanvas(
        exportResult.canvas,
        `background_remove_${getTimestamp()}`,
        format,
        format === "webp" ? 0.92 : 0.95,
      );
    } catch (error) {
      console.error(error);
      // NOTE: cast mirrors the original `error.message` property read;
      // removeBackground rejects with Error instances.
      onError((error as Error).message || "Failed to export background removal.");
    } finally {
      flight.end();
      endExport(format);
    }
  };

  return {
    exportingFormats,
    exportImage,
  };
}
