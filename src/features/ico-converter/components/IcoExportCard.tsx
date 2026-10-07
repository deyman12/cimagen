import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { IcoExportCardProps } from "../hooks/useIcoConverter.js";

export default function IcoExportCard({
  disabled,
  exportMetadata,
  isProcessing,
  onExport,
}: IcoExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Bundles every selected size into one .ico file once an image is uploaded and cropped."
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
            Download ICO
          </>
        )}
      </ExportActionButton>
    </CreatorExportCardShell>
  );
}
