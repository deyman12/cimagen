import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { AppIconExportCardProps } from "../hooks/useAppIconGenerator.js";

export default function AppIconExportCard({
  disabled,
  exportMetadata,
  isProcessing,
  onExport,
}: AppIconExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Download a ZIP package with Android and iOS app icon assets once an image is uploaded."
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
            Generating...
          </>
        ) : (
          <>
            <Download size={18} />
            Download ZIP
          </>
        )}
      </ExportActionButton>
    </CreatorExportCardShell>
  );
}
