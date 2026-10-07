import { Check, Copy, Download, Loader2 } from "lucide-react";
import type { EmojiExportCardProps } from "../hooks/useImageToEmojiMosaic.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";

export default function EmojiExportCard({
  copyState,
  exportFormats,
  exportMetadata,
  exportingFormats,
  hasMosaic,
  isProcessing,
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
        <ExportActionButton
          disabled={!hasMosaic || isProcessing}
          onClick={onCopyText}
          tone="secondary"
        >
          {copyState ? <Check size={16} /> : <Copy size={16} />}
          {copyState ? "Copied" : "Copy emoji text"}
        </ExportActionButton>
        <ExportActionButton
          disabled={!hasMosaic || isProcessing}
          onClick={onDownloadTxt}
        >
          <Download size={16} />
          Download TXT
        </ExportActionButton>
        {exportFormats.map(([format, label]) => (
          <ExportActionButton
            key={format}
            disabled={!hasMosaic || isProcessing || exportingFormats?.[format]}
            onClick={() => onDownloadImage(format)}
          >
            {exportingFormats?.[format] ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}
            {label}
          </ExportActionButton>
        ))}
        <ExportActionButton
          disabled={!hasMosaic || isProcessing}
          onClick={onDownloadJson}
          tone="secondary"
        >
          <Download size={16} />
          JSON tile map
        </ExportActionButton>
      </div>
    </CreatorExportCardShell>
  );
}
