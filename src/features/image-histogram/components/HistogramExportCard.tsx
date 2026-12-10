import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { HistogramExportCardProps } from "../hooks/useImageHistogram.js";

export default function HistogramExportCard({
  disabled,
  exportMetadata,
  isExporting,
  onExport,
}: HistogramExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Export is enabled once an image is loaded. The download is the chart itself as a PNG, drawn with exactly the channels currently visible."
      metadata={exportMetadata}
    >
      <ExportActionButton onClick={() => void onExport()} disabled={disabled}>
        {isExporting ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Download size={16} />
        )}
        Download chart PNG
      </ExportActionButton>
    </CreatorExportCardShell>
  );
}
