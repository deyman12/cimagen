import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { SvgExportCardProps } from "../hooks/useSvgConverter.js";

export default function SvgExportCard({
  disabled,
  exportMetadata,
  isProcessing,
  onExport,
}: SvgExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Export stays enabled once a valid SVG preview exists."
      metadata={exportMetadata}
    >
      <ExportActionButton
        disabled={disabled || isProcessing}
        onClick={onExport}
        size="lg"
        fullWidth
      >
        {isProcessing ? (
          <>
            <Loader2 size={18} className="animate-spin" />
            Converting...
          </>
        ) : (
          <>
            <Download size={18} />
            Download SVG
          </>
        )}
      </ExportActionButton>
    </CreatorExportCardShell>
  );
}
