import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";
import type { DuotoneExportCardProps } from "../hooks/useDuotoneCreator.js";

const EXPORT_FORMATS: Array<[ImageFormat, string]> = [
  ["png", "PNG"],
  ["jpg", "JPG"],
  ["webp", "WEBP"],
];

export default function DuotoneExportCard({
  disabled,
  exportMetadata,
  exportingFormats,
  onExport,
}: DuotoneExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Export is enabled once an image is uploaded. Preview updates live as you switch between duotone modes."
      metadata={exportMetadata}
    >
      <div className="grid grid-cols-3 gap-3">
        {EXPORT_FORMATS.map(([format, label]) => (
          <button
            key={format}
            type="button"
            onClick={() => onExport(format)}
            disabled={disabled || exportingFormats[format]}
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ backgroundColor: "var(--color-primary-600)" }}
          >
            {exportingFormats[format] ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}
            {label}
          </button>
        ))}
      </div>
    </CreatorExportCardShell>
  );
}
