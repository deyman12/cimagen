import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import { IMAGE_EXPORT_FORMATS as EXPORT_FORMATS } from "../../../shared/lib/exportTypes.js";
import type { PassportExportCardProps } from "../hooks/usePassportPhotoMaker.js";

export default function PassportPhotoExportCard({
  disabled,
  exportMetadata,
  exportingFormats,
  isExportingSheet,
  onExport,
  onExportSheet,
}: PassportExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Export is enabled once the background has been replaced. The single photo exports at the preset's exact print size; the sheet tiles it on a 4R page for printing."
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
      <ExportActionButton
        onClick={onExportSheet}
        disabled={disabled || isExportingSheet}
        tone="secondary"
        fullWidth
      >
        {isExportingSheet ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Download size={16} />
        )}
        Print sheet (4R) PNG
      </ExportActionButton>
    </CreatorExportCardShell>
  );
}
