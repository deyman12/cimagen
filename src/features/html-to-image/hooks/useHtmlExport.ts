import { useRef } from "react";
import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import { getTimestamp } from "../lib/index.js";
import type { HtmlExportFormat } from "../lib/index.js";

export default function useHtmlExport({
  onError,
}: {
  onError: (message: string | null) => void;
}) {
  const exportInFlightRef = useRef(false);

  const exportCapture = async (
    canvas: HTMLCanvasElement | null,
    format: HtmlExportFormat,
  ): Promise<void> => {
    // `downloadCanvas` awaits the encoder, so a second click during that window
    // starts a second full-resolution pipeline and delivers a duplicate file.
    // Measured — two clicks in one task produced `html_capture_<ts>.png` twice;
    // the export button is never disabled while encoding, so nothing else
    // rejects it. A ref flips synchronously, inside the first handler.
    if (!canvas || exportInFlightRef.current) {
      return;
    }

    exportInFlightRef.current = true;
    onError(null);

    try {
      await downloadCanvas(
        canvas,
        `html_capture_${getTimestamp()}`,
        format,
        format === "webp" ? 0.92 : 0.95,
      );
    } catch (exportError) {
      // Until C3 this rejected into the click handler with no catch: the encode
      // failure was an unhandled rejection and the page said nothing.
      console.error(exportError);
      onError(
        (exportError instanceof Error
          ? exportError.message
          : undefined) || "Failed to export HTML capture.",
      );
    } finally {
      exportInFlightRef.current = false;
    }
  };

  return {
    exportCapture,
  };
}
