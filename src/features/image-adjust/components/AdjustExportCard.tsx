import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { AdjustExportCardProps } from "../hooks/useImageAdjust.js";

export default function AdjustExportCard({
  disabled,
  exportFormats,
  exportMetadata,
  exportingFormats,
  hasCanvas,
  hasImage,
  isAdjusting,
  onExport,
}: AdjustExportCardProps) {
  let helperText: string | null = null;

  if (!hasImage) {
    helperText = "Upload an image to enable export.";
  } else if (!hasCanvas) {
    helperText = "Reading the image. Export unlocks when it is ready.";
  } else if (isAdjusting) {
    helperText =
      "Applying the tone. Export unlocks on the frame the preview shows.";
  }

  return (
    <CreatorExportCardShell
      description="Download the adjusted image as PNG, JPG, or WebP, at the size it came in."
      metadata={exportMetadata}
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {exportFormats.map(([format, label]) => (
          <ExportActionButton
            key={format}
            disabled={disabled || exportingFormats?.[format]}
            onClick={() => onExport(format)}
          >
            {exportingFormats?.[format] ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}
            {isAdjusting ? "Adjusting..." : label}
          </ExportActionButton>
        ))}
      </div>

      {helperText ? (
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          {helperText}
        </p>
      ) : null}
    </CreatorExportCardShell>
  );
}
