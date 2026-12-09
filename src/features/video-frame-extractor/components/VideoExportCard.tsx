import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { VideoExportCardProps } from "../hooks/useVideoFrameExtractor.js";

export default function VideoExportCard({
  disabled,
  exportMetadata,
  isExporting,
  onExportZip,
}: VideoExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Export is enabled once at least one frame is captured. Download frames one by one from the preview, or take them all in one ZIP."
      metadata={exportMetadata}
    >
      <ExportActionButton onClick={() => void onExportZip()} disabled={disabled}>
        {isExporting ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Download size={16} />
        )}
        Download all frames (ZIP)
      </ExportActionButton>
    </CreatorExportCardShell>
  );
}
