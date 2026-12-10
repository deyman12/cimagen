import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { ImageDiffExportCardProps } from "../hooks/useImageDiffChecker.js";

export default function ImageDiffExportCard({
  disabled,
  exportMetadata,
  isExporting,
  onExport,
}: ImageDiffExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Export is enabled once both images are loaded and compared. The download is the visualization itself: changed pixels highlighted over the dimmed before image, at the compared size."
      metadata={exportMetadata}
    >
      <ExportActionButton onClick={() => void onExport()} disabled={disabled}>
        {isExporting ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Download size={16} />
        )}
        Download diff PNG
      </ExportActionButton>
    </CreatorExportCardShell>
  );
}
