import { useState } from "react";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import { renderFaceBlur } from "../lib/blurPipeline.js";
import { getTimestamp } from "../lib/faceBlurHelpers.js";
import type { FaceDetection } from "../lib/faceBlurHelpers.js";
import type { FaceBlurSettings } from "../lib/faceBlurConstants.js";

/** Best-effort message extraction; preserves the original `.message || fallback` read. */
function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "";
}

export interface UseFaceBlurExportOptions {
  imageSrc: string | null;
  /** Detector faces + manual/corrected regions, already merged by useFaceBlur. */
  regions: FaceDetection[];
  settings: FaceBlurSettings;
  onError: (message: string | null) => void;
}

export type FaceBlurExportViewModel = ReturnType<typeof useFaceBlurExport>;

export default function useFaceBlurExport({
  imageSrc,
  regions,
  settings,
  onError,
}: UseFaceBlurExportOptions) {
  const [isExporting, setIsExporting] = useState(false);
  const flight = useExportSingleFlight();

  const exportImage = async (format: ImageFormat): Promise<void> => {
    if (!imageSrc || isExporting || !regions.length) return;
    // State-only guard: a second click inside the same task still reads
    // `isExporting === false` (B13).
    if (!flight.tryBegin()) return;

    setIsExporting(true);
    onError(null);

    try {
      const canvas = await renderFaceBlur(imageSrc, regions, settings);
      await downloadCanvas(
        canvas,
        `face_blur_${getTimestamp()}`,
        format,
        format === "webp" ? 0.92 : 0.95,
      );
    } catch (error) {
      console.error(error);
      onError(getErrorMessage(error) || "Failed to export processed image.");
    } finally {
      flight.end();
      setIsExporting(false);
    }
  };

  return {
    isExporting,
    exportImage,
  };
}
