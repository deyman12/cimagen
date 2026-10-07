import { Download, Loader2 } from "lucide-react";
import type { PixelExportCardProps } from "../hooks/useImageToPixel.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";

export default function PixelExportCard({
  exportFormats,
  exportingFormats,
  hasPixelArt,
  isProcessing,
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
          <ExportActionButton
            key={format.id}
            onClick={() => onExport(format.id)}
            disabled={!hasPixelArt || isProcessing || exportingFormats?.[format.id]}
          >
            {exportingFormats?.[format.id] ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}
            {format.label}
          </ExportActionButton>
        ))}
      </div>
    </CreatorExportCardShell>
  );
}
