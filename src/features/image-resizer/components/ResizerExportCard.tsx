import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import JobProgress from "../../../shared/ui/JobProgress.tsx";
import type { ResizerExportCardProps } from "../hooks/useImageResizer.js";

export default function ResizerExportCard({
  disabled,
  exportFormats,
  exportMetadata,
  exportingFormats,
  hasFiles,
  isRunning,
  job,
  onExport,
  refusedCount,
}: ResizerExportCardProps) {
  let helperText: string | null = null;

  if (!hasFiles) {
    helperText = "Add at least one readable file to enable export.";
  } else if (isRunning) {
    helperText = "Resizing. One export runs at a time; the newest click wins.";
  } else if (refusedCount > 0) {
    helperText =
      "The limit applies per file, so a row can be skipped while its neighbours are written.";
  }

  return (
    <CreatorExportCardShell
      description="Resize every queued file with one setting and download a single ZIP."
      metadata={exportMetadata}
    >
      {job ? (
        <JobProgress
          barLabel="Resize progress"
          percent={Math.round((job.done / job.planned) * 100)}
          stage={job.stage}
        />
      ) : null}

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
            {exportingFormats?.[format] ? "Resizing..." : label}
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
