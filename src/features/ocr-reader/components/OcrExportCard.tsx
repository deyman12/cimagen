import { CheckCircle, Copy, FileJson, FileText } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { OcrExportCardProps } from "../hooks/useOcrReader.js";

export default function OcrExportCard({
  copiedKey,
  disabled,
  exportMetadata,
  hasImage,
  hasText,
  onCopyJson,
  onCopyText,
  onDownloadJson,
  onDownloadText,
}: OcrExportCardProps) {
  return (
    <CreatorExportCardShell
      metadata={exportMetadata}
      description="Copy the recognized text or export the current editable result as TXT or JSON."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <ExportActionButton disabled={disabled} onClick={onCopyText}>
          {copiedKey === "text" ? (
            <CheckCircle size={16} />
          ) : (
            <Copy size={16} />
          )}
          {copiedKey === "text" ? "Copied Text" : "Copy Text"}
        </ExportActionButton>

        <ExportActionButton disabled={disabled} onClick={onDownloadText}>
          <FileText size={16} />
          Download TXT
        </ExportActionButton>

        <ExportActionButton disabled={disabled} onClick={onCopyJson}>
          {copiedKey === "json" ? (
            <CheckCircle size={16} />
          ) : (
            <Copy size={16} />
          )}
          {copiedKey === "json" ? "Copied JSON" : "Copy JSON"}
        </ExportActionButton>

        <ExportActionButton disabled={disabled} onClick={onDownloadJson}>
          <FileJson size={16} />
          Download JSON
        </ExportActionButton>
      </div>

      {!hasImage ? (
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Upload an image to unlock OCR export options.
        </p>
      ) : !hasText ? (
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Export activates once OCR returns text, or after you type into the
          editable result area.
        </p>
      ) : null}
    </CreatorExportCardShell>
  );
}
