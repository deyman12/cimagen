import { Check, Copy, Download, Loader2 } from "lucide-react";
import type { AsciiExportCardProps } from "../hooks/useImageToAscii.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";

export default function AsciiExportCard({
  asciiMeta,
  copyState,
  exportFormats,
  exportingFormats,
  hasResult,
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
        <button
          type="button"
          onClick={onCopyText}
          disabled={!hasResult}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
        >
          {copyState ? <Check size={16} /> : <Copy size={16} />}
          {copyState ? "Copied" : "Copy Text"}
        </button>
        <button
          type="button"
          onClick={onDownloadText}
          disabled={!hasResult}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ backgroundColor: "var(--color-primary-600)" }}
        >
          <Download size={16} />
          Download TXT
        </button>
        {exportFormats
          .filter(([format]) => format !== "txt")
          .map(([format, label]) => (
            <button
              key={format}
              type="button"
              onClick={() => onDownloadImage(format)}
              disabled={!hasResult || exportingFormats?.[format]}
              className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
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
      </div>
    </CreatorExportCardShell>
  );
}
