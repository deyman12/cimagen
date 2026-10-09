import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { FaceBlurResultDetailsCardProps } from "../hooks/useFaceBlur.js";

export default function FaceBlurResultDetailsCard({
  crowdedHint,
  detectionInfo,
  exportFormats,
  regions,
  exportingFormats,
  resultSummary,
  onExport,
}: FaceBlurResultDetailsCardProps) {
  const isAnyExporting = Object.values(exportingFormats).some(
    (flag) => flag === true,
  );
  return (
    <CreatorExportCardShell title="Result Details" metadata={resultSummary}>
      <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
        {regions.length
          ? "Click a face box to exclude it, drag any box to move it, or add your own blur area."
          : "Upload an image to run local face detection and blur controls."}
      </p>

      {detectionInfo?.note && (
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          {detectionInfo.note}
        </p>
      )}
      {detectionInfo?.warning && (
        <p className="text-xs m-0" style={{ color: "#b45309" }}>
          {detectionInfo.warning}
        </p>
      )}
      {crowdedHint && (
        <p className="text-xs m-0" style={{ color: "#b45309" }}>
          {crowdedHint}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {exportFormats.map(([format, label]) => (
          <ExportActionButton
            key={format}
            onClick={() => {
              void onExport(format);
            }}
            disabled={isAnyExporting || !regions.length}
          >
            {exportingFormats[format] ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}
            {label}
          </ExportActionButton>
        ))}
      </div>
    </CreatorExportCardShell>
  );
}
