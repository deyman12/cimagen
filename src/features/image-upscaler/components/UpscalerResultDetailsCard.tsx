import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import JobProgress from "../../../shared/ui/JobProgress.tsx";
import type { UpscalerResultDetailsCardProps } from "../hooks/useImageUpscaler.js";

export default function UpscalerResultDetailsCard({
  exportFormats,
  exportingFormats,
  isAnyExporting,
  exportProgress,
  hasImage,
  onExport,
  resultSummary,
  selectedModel,
  upscaleScale,
}: UpscalerResultDetailsCardProps) {
  return (
    <CreatorExportCardShell
      title="Result Details"
      description="The preview is a downsampled pass, so the first export re-runs the upscale at full resolution and takes longer than the preview does. Choosing another format reuses that result instead of running it again."
      metadata={resultSummary}
    >
      {/* The two settings echoes stay a separate grid from the result facts:
          merging them into `metadata` would reorder what the card *says*, which
          is a content decision rather than a chrome fold. */}
      <div className="grid grid-cols-2 gap-3">
        <div
          className="rounded-lg border px-3 py-3"
          style={{ borderColor: "var(--border-color)" }}
        >
          <p
            className="text-xs m-0 mb-1"
            style={{ color: "var(--text-tertiary)" }}
          >
            Selected model
          </p>
          <p
            className="text-sm font-semibold m-0"
            style={{ color: "var(--text-primary)" }}
          >
            {selectedModel?.label || "-"}
          </p>
        </div>
        <div
          className="rounded-lg border px-3 py-3"
          style={{ borderColor: "var(--border-color)" }}
        >
          <p
            className="text-xs m-0 mb-1"
            style={{ color: "var(--text-tertiary)" }}
          >
            Scale factor
          </p>
          <p
            className="text-sm font-semibold m-0"
            style={{ color: "var(--text-primary)" }}
          >
            {upscaleScale}x
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        {exportFormats.map(([format, label]) => (
          <ExportActionButton
            key={format}
            onClick={() => onExport(format)}
            disabled={!hasImage || isAnyExporting}
          >
            {exportingFormats?.[format] ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}
            {label}
          </ExportActionButton>
        ))}
      </div>

      {/* A8-C5: the export re-runs the full-resolution upscale, so the spinner
          above is minutes of silence on a large photo. Shown only while an
          export is actually running, fed by the pipeline's own status stream. */}
      {exportProgress?.running ? (
        <div
          className="rounded-lg border px-3 py-3"
          style={{ borderColor: "var(--border-color)" }}
        >
          <JobProgress
            barLabel="Upscale inference progress"
            elapsedLabel={exportProgress.elapsedLabel}
            percent={exportProgress.percent}
            stage={exportProgress.message || "Exporting"}
          />
        </div>
      ) : null}
    </CreatorExportCardShell>
  );
}
