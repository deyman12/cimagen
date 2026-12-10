import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { PdfToImageExportCardProps } from "../hooks/usePdfToImage.js";

export default function PdfToImageExportCard({
  disabled,
  exportMetadata,
  isExporting,
  onExportZip,
}: PdfToImageExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Export is enabled once a PDF is loaded. Each page renders at the chosen scale; download pages one by one from the preview, or take them all in one ZIP."
      metadata={exportMetadata}
    >
      <ExportActionButton onClick={() => void onExportZip()} disabled={disabled}>
        {isExporting ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Download size={16} />
        )}
        Download all pages (ZIP)
      </ExportActionButton>
    </CreatorExportCardShell>
  );
}
