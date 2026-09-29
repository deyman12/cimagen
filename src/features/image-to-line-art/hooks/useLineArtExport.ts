import { useState } from "react";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import {
  createLineArtExportCanvas,
  getTimestamp,
  type LineArtSettings,
} from "../lib/index.js";

export default function useLineArtExport({
  backgroundValue,
  imageSrc,
  onError,
  settings,
}: {
  backgroundValue: string;
  imageSrc: string | null;
  onError: (message: string | null) => void;
  settings: LineArtSettings;
}) {
  const [exportingFormats, setExportingFormats] = useState<
    Record<string, boolean>
  >({});

  const flight = useExportSingleFlight();

  const exportLineArt = async (format: ImageFormat): Promise<void> => {
    if (!imageSrc || exportingFormats[format]) {
      return;
    }
    // The per-format state flag only commits after this handler returns, so a
    // same-task second click still reads `undefined` (B13).
    if (!flight.tryBegin(format)) return;

    setExportingFormats((current) => ({ ...current, [format]: true }));
    onError(null);

    try {
      const canvas = await createLineArtExportCanvas(imageSrc, {
        ...settings,
        background: backgroundValue,
      });
      await downloadCanvas(
        canvas,
        `line_art_${getTimestamp()}`,
        format,
        format === "webp" ? 0.92 : 0.95,
      );
    } catch (exportError) {
      console.error(exportError);
      // Behavior freeze: original read `exportError.message` unguarded; coerce
      // non-Error throws to the same fallback string.
      const message = exportError instanceof Error ? exportError.message : "";
      onError(message || "Failed to export line art image.");
    } finally {
      flight.end(format);
      setExportingFormats((current) => ({ ...current, [format]: false }));
    }
  };

  return {
    exportLineArt,
    exportingFormats,
  };
}
