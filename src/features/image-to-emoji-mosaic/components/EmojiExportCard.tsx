import { Check, Copy, Download, Loader2 } from "lucide-react";
import type { EmojiExportCardProps } from "../hooks/useImageToEmojiMosaic.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";

export default function EmojiExportCard({
  copyState,
  exportFormats,
  exportMetadata,
  exportingFormats,
  hasMosaic,
  onCopyText,
  onDownloadImage,
  onDownloadJson,
  onDownloadTxt,
}: EmojiExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Copy the emoji mosaic text or export it as text, JSON tile data, or rendered image formats."
      metadata={exportMetadata}
    >
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onCopyText}
          disabled={!hasMosaic}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
        >
          {copyState ? <Check size={16} /> : <Copy size={16} />}
          {copyState ? "Copied" : "Copy emoji text"}
        </button>
        <button
          type="button"
          onClick={onDownloadTxt}
          disabled={!hasMosaic}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ backgroundColor: "var(--color-primary-600)" }}
        >
          <Download size={16} />
          Download TXT
        </button>
        {exportFormats.map(([format, label]) => (
          <button
            key={format}
            type="button"
            onClick={() => onDownloadImage(format)}
            disabled={!hasMosaic || exportingFormats?.[format]}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ backgroundColor: "var(--color-primary-600)" }}
          >
            {exportingFormats?.[format] ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={onDownloadJson}
          disabled={!hasMosaic}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
        >
          <Download size={16} />
          JSON tile map
        </button>
      </div>
    </CreatorExportCardShell>
  );
}
