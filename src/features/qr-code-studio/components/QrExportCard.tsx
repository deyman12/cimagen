import { Download } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { QrExportCardProps } from "../hooks/useQrCodeStudio.js";

export default function QrExportCard({
  disabled,
  exportMetadata,
  onExport,
}: QrExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Downloads the QR code as a PNG at the size set in Settings, with a quiet zone around it so scanners can lock on. Enabled once there is text to encode."
      metadata={exportMetadata}
    >
      <ExportActionButton onClick={() => void onExport()} disabled={disabled}>
        <Download size={16} />
        PNG
      </ExportActionButton>
    </CreatorExportCardShell>
  );
}
