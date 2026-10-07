import { Check, Copy, Download } from "lucide-react";
import type { AnsiExportCardProps } from "../hooks/useImageToAnsiArt.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";

export default function AnsiExportCard({
  ansiResult,
  copyState,
  exportMetadata,
  isProcessing,
  onCopyText,
  onDownloadPreviewImage,
  onDownloadText,
}: AnsiExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Copy the terminal-ready ANSI output or download text and preview-image exports."
      metadata={exportMetadata}
    >
      <div className="flex flex-wrap gap-3">
        <ExportActionButton
          disabled={!ansiResult || isProcessing}
          onClick={() => onCopyText("raw")}
          tone="secondary"
        >
          {copyState === "raw" ? <Check size={16} /> : <Copy size={16} />}
          Copy ANSI
        </ExportActionButton>
        <ExportActionButton
          disabled={!ansiResult || isProcessing}
          onClick={() => onCopyText("formatted")}
          tone="secondary"
        >
          {copyState === "formatted" ? (
            <Check size={16} />
          ) : (
            <Copy size={16} />
          )}
          Copy formatted
        </ExportActionButton>
        <ExportActionButton
          disabled={!ansiResult || isProcessing}
          onClick={() => onDownloadText("txt")}
        >
          <Download size={16} />
          Download TXT
        </ExportActionButton>
        <ExportActionButton
          disabled={!ansiResult || isProcessing}
          onClick={() => onDownloadText("ansi")}
        >
          <Download size={16} />
          Download ANSI
        </ExportActionButton>
        <ExportActionButton
          disabled={!ansiResult || isProcessing}
          onClick={onDownloadPreviewImage}
        >
          <Download size={16} />
          Download PNG Preview
        </ExportActionButton>
      </div>
    </CreatorExportCardShell>
  );
}
