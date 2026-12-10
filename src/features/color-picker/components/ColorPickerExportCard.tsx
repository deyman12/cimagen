import { Download, Loader2 } from "lucide-react";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";
import type { ColorPickerExportCardProps } from "../hooks/useColorPicker.js";

export default function ColorPickerExportCard({
  disabled,
  exportMetadata,
  isExporting,
  onExport,
}: ColorPickerExportCardProps) {
  return (
    <CreatorExportCardShell
      description="Export is enabled once at least one colour sits in the sample history. The download is a PNG strip of the picked colours, each labelled with its HEX value, in sampling order."
      metadata={exportMetadata}
    >
      <ExportActionButton onClick={() => void onExport()} disabled={disabled}>
        {isExporting ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Download size={16} />
        )}
        Download palette PNG
      </ExportActionButton>
    </CreatorExportCardShell>
  );
}
