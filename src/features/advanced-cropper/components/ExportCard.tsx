import { Download, Loader2 } from "lucide-react";
import type { ExportCardProps } from "../hooks/useAdvancedCropper.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";

export default function ExportCard({
  exportFormats,
  hasImage,
  isExporting,
  onExport,
}: ExportCardProps) {
  return (
    <CreatorExportCardShell>
      <div className="flex flex-wrap gap-3">
        {exportFormats.map(([format, label]) => (
          <ExportActionButton
            key={format}
            disabled={!hasImage || isExporting}
            onClick={() => onExport(format)}
          >
            {isExporting ? (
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
