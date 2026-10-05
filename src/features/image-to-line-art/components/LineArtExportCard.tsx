import { Download, Loader2 } from "lucide-react";
import type { LineArtExportCardProps } from "../hooks/useImageToLineArt.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";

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
          <button
            key={format}
            type="button"
            onClick={() => onExport(format)}
            disabled={!hasImage || exportingFormats?.[format]}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ backgroundColor: "var(--color-primary-600)" }}
          >
            {exportingFormats?.[format] ? (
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
