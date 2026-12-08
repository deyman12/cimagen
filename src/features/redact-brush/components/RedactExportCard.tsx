import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import { IMAGE_EXPORT_FORMATS as EXPORT_FORMATS } from "../../../shared/lib/exportTypes.js";
import type { RedactExportCardProps } from "../hooks/useRedactBrush.js";

export default function RedactExportCard({
  disabled,
  exportMetadata,
  exportingFormats,
  onExport,
}: RedactExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Exports the image at full resolution with every region applied — the outlines in the preview are guides and are never exported. Export is enabled once an image is uploaded."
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
