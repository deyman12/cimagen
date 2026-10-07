import { AlertTriangle, Download } from "lucide-react";
import type { HtmlExportCardProps } from "../hooks/useHtmlToImage.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";
import ExportActionButton from "../../../shared/ui/ExportActionButton.tsx";

export default function HtmlExportCard({
  assetIssueNotice,
  capturedCanvas,
  exportFormats,
  isRendering,
  metadata,
  onExport,
}: HtmlExportCardProps) {
  return (
    <CreatorExportCardShell
      title="Export Image"
      description="Download the currently rendered capture using the active viewport, scale, and presentation settings."
      metadata={metadata}
    >
      {assetIssueNotice && (
        <div
          className="flex items-start gap-2 rounded-lg border px-3 py-3 text-xs"
          style={{
            borderColor: "rgba(180, 83, 9, 0.18)",
            backgroundColor: "rgba(180, 83, 9, 0.08)",
            color: "#b45309",
          }}
        >
          <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
          <span>{assetIssueNotice}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {exportFormats.map(([format, label]) => (
          <ExportActionButton
            key={format}
            onClick={() => onExport(format)}
            disabled={!capturedCanvas || isRendering}
          >
            <Download size={16} />
            {label}
          </ExportActionButton>
        ))}
      </div>
    </CreatorExportCardShell>
  );
}
