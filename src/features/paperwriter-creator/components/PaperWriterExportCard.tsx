import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { PaperWriterExportCardProps } from "../hooks/usePaperWriterCreator.js";

export default function PaperWriterExportCard({
  disabled,
  exportMetadata,
  exportingState,
  onDownloadAll,
  onDownloadCurrent,
}: PaperWriterExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Exports become available once pages are generated from your text."
      metadata={exportMetadata}
    >
      <div className="grid grid-cols-2 gap-3">
        <ExportActionButton
          onClick={onDownloadCurrent}
          disabled={disabled || exportingState.current}
        >
          {exportingState.current ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Download size={16} />
          )}
          Current Page
        </ExportActionButton>
        <ExportActionButton
          onClick={onDownloadAll}
          disabled={disabled || exportingState.all}
        >
          {exportingState.all ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Download size={16} />
          )}
          Download All
        </ExportActionButton>
      </div>
    </CreatorExportCardShell>
  );
}
