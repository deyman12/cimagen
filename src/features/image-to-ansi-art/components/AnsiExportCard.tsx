import { Check, Copy, Download } from "lucide-react";
import type { AnsiExportCardProps } from "../hooks/useImageToAnsiArt.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";

export default function AnsiExportCard({
  ansiResult,
  copyState,
  exportMetadata,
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
        <button
          type="button"
          onClick={() => onCopyText("raw")}
          disabled={!ansiResult}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
        >
          {copyState === "raw" ? <Check size={16} /> : <Copy size={16} />}
          Copy ANSI
        </button>
        <button
          type="button"
          onClick={() => onCopyText("formatted")}
          disabled={!ansiResult}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
        >
          {copyState === "formatted" ? <Check size={16} /> : <Copy size={16} />}
          Copy formatted
        </button>
        <button
          type="button"
          onClick={() => onDownloadText("txt")}
          disabled={!ansiResult}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ backgroundColor: "var(--color-primary-600)" }}
        >
          <Download size={16} />
          Download TXT
        </button>
        <button
          type="button"
          onClick={() => onDownloadText("ansi")}
          disabled={!ansiResult}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ backgroundColor: "var(--color-primary-600)" }}
        >
          <Download size={16} />
          Download ANSI
        </button>
        <button
          type="button"
          onClick={onDownloadPreviewImage}
          disabled={!ansiResult}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ backgroundColor: "var(--color-primary-600)" }}
        >
          <Download size={16} />
          Download PNG Preview
        </button>
      </div>
    </CreatorExportCardShell>
  );
}
