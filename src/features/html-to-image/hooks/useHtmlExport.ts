import { downloadCanvas } from "../../../shared/lib/exportImage.js";
import { getTimestamp } from "../lib/index.js";
import type { HtmlExportFormat } from "../lib/index.js";

export default function useHtmlExport() {
  const exportCapture = async (
    canvas: HTMLCanvasElement | null,
    format: HtmlExportFormat,
  ): Promise<void> => {
    if (!canvas) return;

    await downloadCanvas(
      canvas,
      `html_capture_${getTimestamp()}`,
      format,
      format === "webp" ? 0.92 : 0.95,
    );
  };

  return {
    exportCapture,
  };
}
