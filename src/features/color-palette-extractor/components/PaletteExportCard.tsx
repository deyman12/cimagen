import { Check, Copy, Download } from "lucide-react";
import type { PaletteExportCardProps } from "../hooks/useColorPaletteExtractor.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";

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
        <ExportActionButton
          disabled={!hasPalette}
          onClick={onCopyHex}
          tone="secondary"
        >
          {copyState === "hex" ? <Check size={16} /> : <Copy size={16} />}
          Copy HEX list
        </ExportActionButton>
        <ExportActionButton
          disabled={!hasPalette || !cssVariables}
          onClick={onCopyCss}
          tone="secondary"
        >
          {copyState === "css" ? <Check size={16} /> : <Copy size={16} />}
          Copy CSS vars
        </ExportActionButton>
        <ExportActionButton
          disabled={!hasPalette}
          onClick={onDownloadTxt}
        >
          <Download size={16} />
          Download TXT
        </ExportActionButton>
        <ExportActionButton
          disabled={!hasPalette || !jsonExport}
          onClick={onDownloadJson}
        >
          <Download size={16} />
          Download JSON
        </ExportActionButton>
      </div>
    </CreatorExportCardShell>
  );
}
