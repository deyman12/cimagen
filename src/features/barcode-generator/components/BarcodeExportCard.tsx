import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { BarcodeExportCardProps } from "../hooks/useBarcodeGenerator.js";

export default function BarcodeExportCard({
  disabled,
  exportMetadata,
  isExporting,
  onExportPng,
  onExportSvg,
}: BarcodeExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Downloads the barcode with its quiet zones included, so scanners can lock on. PNG renders the bars to a bitmap; the SVG keeps them as vector rectangles. Enabled once the text encodes cleanly."
      metadata={exportMetadata}
    >
      <div className="grid grid-cols-2 gap-3">
        <ExportActionButton
          onClick={() => void onExportPng()}
          disabled={disabled}
        >
          {isExporting ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Download size={16} />
          )}
          PNG
        </ExportActionButton>
        <ExportActionButton
          onClick={() => void onExportSvg()}
          disabled={disabled}
          tone="secondary"
        >
          {isExporting ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Download size={16} />
          )}
          SVG
        </ExportActionButton>
      </div>
    </CreatorExportCardShell>
  );
}
