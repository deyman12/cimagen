import {
  CheckCircle,
  Copy,
  FileJson,
  FileText,
  FileX,
} from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { MetadataViewerViewModel } from "../hooks/useMetadataViewer.js";

type MetadataExportCardProps = MetadataViewerViewModel["exportCard"];

export default function MetadataExportCard({
  copiedKey,
  exportMetadata,
  hasImage,
  hasMetadata,
  onCopyJson,
  onCopyText,
  onDownloadClean,
  onDownloadJson,
  onDownloadText,
}: MetadataExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Copy or download the current metadata result, or save a clean image without embedded metadata."
      metadata={exportMetadata}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <ExportActionButton disabled={!hasMetadata} onClick={onCopyJson}>
          {copiedKey === "export-json" ? (
            <CheckCircle size={16} />
          ) : (
            <Copy size={16} />
          )}
          {copiedKey === "export-json" ? "Copied JSON" : "Copy JSON"}
        </ExportActionButton>

        <ExportActionButton disabled={!hasMetadata} onClick={onDownloadJson}>
          <FileJson size={16} />
          Download JSON
        </ExportActionButton>

        <ExportActionButton disabled={!hasMetadata} onClick={onCopyText}>
          {copiedKey === "export-text" ? (
            <CheckCircle size={16} />
          ) : (
            <Copy size={16} />
          )}
          {copiedKey === "export-text" ? "Copied Text" : "Copy Parsed Text"}
        </ExportActionButton>

        <ExportActionButton disabled={!hasMetadata} onClick={onDownloadText}>
          <FileText size={16} />
          Download TXT
        </ExportActionButton>

        <div className="sm:col-span-2">
          <ExportActionButton disabled={!hasImage} onClick={onDownloadClean}>
            <FileX size={16} />
            Download Without Metadata
          </ExportActionButton>
        </div>
      </div>

      {!hasImage ? (
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Upload an image to unlock metadata export and clean-image download.
        </p>
      ) : !hasMetadata ? (
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Metadata export activates once the current method returns readable
          fields.
        </p>
      ) : null}
    </CreatorExportCardShell>
  );
}
