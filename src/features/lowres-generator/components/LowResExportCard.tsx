import { Download, Loader2 } from "lucide-react";
import type { LowResExportCardProps } from "../hooks/useLowResGenerator.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";

export default function LowResExportCard({
  disabled,
  exportFormats,
  exportMetadata,
  exportingFormats,
  hasImage,
  hasPreview,
  isProcessing,
  onExport,
}: LowResExportCardProps) {
  let helperText: string | null = null;

  if (!hasImage) {
    helperText = "Upload an image to enable export.";
  } else if (isProcessing) {
    helperText =
      "Preview is updating. Export unlocks when processing finishes.";
  } else if (!hasPreview) {
    helperText =
      "Preview unavailable. Adjust settings or upload another image to continue.";
  }

  return (
    <CreatorExportCardShell
      description="Download the processed low-resolution image as JPG, PNG, or WEBP using the current settings."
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
            {isProcessing ? "Processing..." : label}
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
