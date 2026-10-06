import { CheckCircle2, Copy, Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import CreatorSelect from "../../../shared/ui/CreatorSelect.tsx";
import type { BlueArchiveLogoExportCardProps } from "../hooks/useBlueArchiveLogo.js";

export default function BlueArchiveLogoExportCard({
  copyState,
  disabled,
  exportFormat,
  exportFormats,
  exportMetadata,
  exportingKey,
  onCopy,
  onDownload,
  onFormatChange,
}: BlueArchiveLogoExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Preview updates automatically. Download the current composition or copy a PNG to the clipboard."
      metadata={exportMetadata}
    >
      <CreatorSelect
        label="Export Format"
        value={exportFormat}
        options={exportFormats}
        onChange={onFormatChange}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <ExportActionButton
          disabled={disabled || Boolean(exportingKey)}
          onClick={onDownload}
        >
          {exportingKey === exportFormat ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Download size={16} />
          )}
          {`Download ${exportFormat.toUpperCase()}`}
        </ExportActionButton>

        <ExportActionButton
          disabled={disabled || Boolean(exportingKey)}
          onClick={onCopy}
          tone="secondary"
        >
          {exportingKey === "copy" ? (
            <Loader2 size={16} className="animate-spin" />
          ) : copyState === "copied" ? (
            <CheckCircle2 size={16} />
          ) : (
            <Copy size={16} />
          )}
          {copyState === "copied" ? "Copied PNG" : "Copy PNG"}
        </ExportActionButton>
      </div>
    </CreatorExportCardShell>
  );
}
