import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import JobProgress from "../../../shared/ui/JobProgress.tsx";
import type { CompressorExportCardProps } from "../hooks/useImageCompressor.js";

export default function CompressorExportCard({
  disabled,
  exportFormats,
  exportMetadata,
  exportingFormats,
  hasCanvas,
  hasImage,
  isCompressing,
  job,
  onExport,
}: CompressorExportCardProps) {
  let helperText: string | null = null;

  if (!hasImage) {
    helperText = "Upload an image to enable export.";
  } else if (!hasCanvas) {
    helperText = "Reading the image. Export unlocks when it is ready.";
  } else if (isCompressing) {
    helperText =
      "Searching encodings. One export runs at a time; the newest click wins.";
  }

  return (
    <CreatorExportCardShell
      description="Compress to the target size and download the result as JPG, WebP, or PNG."
      metadata={exportMetadata}
    >
      {job ? (
        <JobProgress
          barLabel="Compression progress"
          percent={Math.round((job.done / job.planned) * 100)}
          stage={job.stage}
        />
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {exportFormats.map(([format, label]) => (
          <ExportActionButton
            key={format}
            disabled={disabled || isCompressing || exportingFormats?.[format]}
            onClick={() => onExport(format)}
          >
            {exportingFormats?.[format] ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}
            {exportingFormats?.[format] ? "Compressing..." : label}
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
