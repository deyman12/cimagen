import { Download, Loader2 } from "lucide-react";
import type { PixelExportCardProps } from "../hooks/useImageToPixel.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";

export default function PixelExportCard({
  exportFormats,
  exportingFormats,
  hasPixelArt,
  metadata,
  onExport,
}: PixelExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Download the current pixel-art result in raster, SVG, or raw JSON tile data."
      metadata={metadata}
    >
      <div className="grid grid-cols-2 gap-3">
        {exportFormats.map((format) => (
          <button
            key={format.id}
            type="button"
            onClick={() => onExport(format.id)}
            disabled={!hasPixelArt || exportingFormats?.[format.id]}
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ backgroundColor: "var(--color-primary-600)" }}
          >
            {exportingFormats?.[format.id] ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}
            {format.label}
          </button>
        ))}
      </div>
    </CreatorExportCardShell>
  );
}
