import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { PdfExportCardProps } from "../hooks/usePdfConverter.js";

export default function PdfExportCard({
  disabled,
  exportMetadata,
  hasImages,
  isProcessing,
  onExport,
}: PdfExportCardProps) {
  return (
    <CreatorExportCardShell
      metadata={exportMetadata}
      description="Download the current image stack as a single PDF using the active page and layout settings."
    >
      <ExportActionButton
        disabled={disabled}
        onClick={onExport}
        fullWidth
      >
        {isProcessing ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Download size={16} />
        )}
        {isProcessing ? "Generating PDF..." : "Download PDF"}
      </ExportActionButton>

      {!hasImages ? (
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Upload one or more images to build a PDF document.
        </p>
      ) : null}
    </CreatorExportCardShell>
  );
}
