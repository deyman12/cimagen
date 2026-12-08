import { Archive, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import { IMAGE_EXPORT_FORMATS as EXPORT_FORMATS } from "../../../shared/lib/exportTypes.js";
import type { SplitterExportCardProps } from "../hooks/useImageSplitter.js";

export default function SplitterExportCard({
  disabled,
  exportMetadata,
  exportingFormats,
  onExport,
}: SplitterExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Downloads a ZIP archive with every tile in the chosen format, named in reading order. Export is enabled once an image is uploaded and split."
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
              <Archive size={16} />
            )}
            {label}
          </ExportActionButton>
        ))}
      </div>
    </CreatorExportCardShell>
  );
}
