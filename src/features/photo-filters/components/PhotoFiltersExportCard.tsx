import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import { IMAGE_EXPORT_FORMATS as EXPORT_FORMATS } from "../../../shared/lib/exportTypes.js";
import type { PhotoFiltersExportCardProps } from "../hooks/usePhotoFilters.js";

export default function PhotoFiltersExportCard({
  disabled,
  exportMetadata,
  exportingFormats,
  onExport,
}: PhotoFiltersExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Export is enabled once an image is uploaded. The export renders at the image's full size, not the scaled preview."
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
