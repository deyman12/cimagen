import { useState } from "react";
import type { PixelArt, PixelSettings } from "../lib/index.js";
import {
  createPixelJson,
  createPixelSvg,
  exportPixelBlob,
  exportPixelCanvas,
  renderPixelArtCanvas,
} from "../lib/index.js";

interface UsePixelExportParams {
  backgroundValue: string;
  onError: (message: string | null) => void;
  pixelArt: PixelArt | null;
  settings: PixelSettings;
}

export default function usePixelExport({
  backgroundValue,
  onError,
  pixelArt,
  settings,
}: UsePixelExportParams) {
  const [exportingFormats, setExportingFormats] = useState<
    Record<string, boolean>
  >({});

  const exportFormat = async (format: string): Promise<void> => {
    if (!pixelArt || exportingFormats[format]) {
      return;
    }

    setExportingFormats((current) => ({ ...current, [format]: true }));

    try {
      if (format === "svg") {
        exportPixelBlob(
          createPixelSvg(pixelArt, {
            scale: settings.outputScale,
            background: backgroundValue,
          }),
          "svg",
          "image/svg+xml;charset=utf-8",
        );
        return;
      }

      if (format === "json") {
        exportPixelBlob(
          createPixelJson(pixelArt),
          "json",
          "application/json;charset=utf-8",
        );
        return;
      }

      const canvas = renderPixelArtCanvas(pixelArt, {
        scale: settings.outputScale,
        background: backgroundValue,
        showGrid: format === "pixel-png" ? settings.showGrid : false,
        smoothing: format === "png",
      });
      await exportPixelCanvas(canvas);
    } catch (exportError) {
      console.error(exportError);
      onError(
        (exportError instanceof Error
          ? exportError.message
          : undefined) || "Failed to export pixel art.",
      );
    } finally {
      setExportingFormats((current) => ({ ...current, [format]: false }));
    }
  };

  return {
    exportFormat,
    exportingFormats,
  };
}
