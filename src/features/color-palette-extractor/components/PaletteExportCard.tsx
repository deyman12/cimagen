import { Check, Copy, Download } from "lucide-react";
import type { PaletteExportCardProps } from "../hooks/useColorPaletteExtractor.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";

export default function PaletteExportCard({
  copyState,
  cssVariables,
  hasPalette,
  jsonExport,
  metadata,
  onCopyCss,
  onCopyHex,
  onDownloadJson,
  onDownloadTxt,
}: PaletteExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Copy or download the extracted palette in simple text, CSS variable, or JSON forms."
      metadata={metadata}
    >
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onCopyHex}
          disabled={!hasPalette}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
        >
          {copyState === "hex" ? <Check size={16} /> : <Copy size={16} />}
          Copy HEX list
        </button>
        <button
          type="button"
          onClick={onCopyCss}
          disabled={!hasPalette || !cssVariables}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
        >
          {copyState === "css" ? <Check size={16} /> : <Copy size={16} />}
          Copy CSS vars
        </button>
        <button
          type="button"
          onClick={onDownloadTxt}
          disabled={!hasPalette}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ backgroundColor: "var(--color-primary-600)" }}
        >
          <Download size={16} />
          Download TXT
        </button>
        <button
          type="button"
          onClick={onDownloadJson}
          disabled={!hasPalette || !jsonExport}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
          style={{ backgroundColor: "var(--color-primary-600)" }}
        >
          <Download size={16} />
          Download JSON
        </button>
      </div>
    </CreatorExportCardShell>
  );
}
