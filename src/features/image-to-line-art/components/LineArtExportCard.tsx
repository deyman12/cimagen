import { Download, Loader2 } from "lucide-react";
import type { LineArtExportCardProps } from "../hooks/useImageToLineArt.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";

export default function LineArtExportCard({
  exportFormats,
  exportMetadata,
  exportingFormats,
  hasImage,
  onExport,
}: LineArtExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Download the processed line-art image using the current background and output scale settings."
      metadata={exportMetadata}
    >
      <div className="flex flex-wrap gap-3">
        {exportFormats.map(([format, label]) => (
          <ExportActionButton
            key={format}
            onClick={() => onExport(format)}
            disabled={!hasImage || exportingFormats?.[format]}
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
    </CreatorExportCardShell>
  );
}
