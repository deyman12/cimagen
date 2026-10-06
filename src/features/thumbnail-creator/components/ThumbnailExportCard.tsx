import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import { IMAGE_EXPORT_FORMATS as EXPORT_FORMATS } from "../../../shared/lib/exportTypes.js";
import type { ThumbnailExportCardProps } from "../hooks/useThumbnailCreator.js";

export default function ThumbnailExportCard({
  disabled,
  exportMetadata,
  exportingFormats,
  onExport,
}: ThumbnailExportCardProps) {
  return (
    <CreatorExportCardShell
      description="The export stays disabled until title text is entered. Preview updates live as you type."
      metadata={exportMetadata}
    >
      <div className="grid grid-cols-3 gap-3">
        {EXPORT_FORMATS.map(([format, label]) => (
          <ExportActionButton
            key={format}
            onClick={() => onExport(format)}
            disabled={disabled || exportingFormats[format]}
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
