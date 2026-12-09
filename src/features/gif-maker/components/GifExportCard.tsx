import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { GifExportCardProps } from "../hooks/useGifMaker.js";

export default function GifExportCard({
  disabled,
  exportMetadata,
  isExporting,
  onExport,
}: GifExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Export is enabled once at least one frame is uploaded. Every frame is encoded at the output size shown in the metadata, with its own 256-color palette."
      metadata={exportMetadata}
    >
      <ExportActionButton onClick={() => void onExport()} disabled={disabled}>
        {isExporting ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Download size={16} />
        )}
        Download GIF
      </ExportActionButton>
    </CreatorExportCardShell>
  );
}
