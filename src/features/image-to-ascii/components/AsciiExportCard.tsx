import { Check, Copy, Download, Loader2 } from "lucide-react";
import type { AsciiExportCardProps } from "../hooks/useImageToAscii.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";

export default function AsciiExportCard({
  asciiMeta,
  copyState,
  exportFormats,
  exportingFormats,
  hasResult,
  isProcessing,
  onCopyText,
  onDownloadImage,
  onDownloadText,
  settings,
}: AsciiExportCardProps) {
  const statRows: Array<[string, string | number]> = [
    ["Columns", asciiMeta?.columns || "-"],
    ["Lines", asciiMeta?.lines || "-"],
    ["Characters", asciiMeta?.characters || "-"],
    ["Color", settings.colorful ? "On" : "Off"],
  ];

  return (
    <CreatorExportCardShell
      description="Export the current ASCII result directly as text or rendered image output. No extra create step required."
      metadata={statRows}
    >
      <div className="grid grid-cols-2 gap-3">
        <ExportActionButton
          disabled={!hasResult || isProcessing}
          onClick={onCopyText}
          tone="secondary"
        >
          {copyState ? <Check size={16} /> : <Copy size={16} />}
          {copyState ? "Copied" : "Copy Text"}
        </ExportActionButton>
        <ExportActionButton
          disabled={!hasResult || isProcessing}
          onClick={onDownloadText}
        >
          <Download size={16} />
          Download TXT
        </ExportActionButton>
        {exportFormats
          .filter(([format]) => format !== "txt")
          .map(([format, label]) => (
            <ExportActionButton
              key={format}
              disabled={!hasResult || isProcessing || exportingFormats?.[format]}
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
      </div>
    </CreatorExportCardShell>
  );
}
