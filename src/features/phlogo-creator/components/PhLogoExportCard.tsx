import { Download, Loader2 } from "lucide-react";
import type { PhLogoExportCardProps } from "../hooks/usePhLogoCreator.js";
import { IMAGE_EXPORT_FORMATS as EXPORT_FORMATS } from "../../../shared/lib/exportTypes.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";

export default function PhLogoExportCard({
  disabled,
  exportMetadata,
  exportingFormats,
  onExport,
}: PhLogoExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Export is enabled once both text fields are filled. Preview updates automatically."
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
