import { AlertTriangle, Download } from "lucide-react";
import type { HtmlExportCardProps } from "../hooks/useHtmlToImage.js";
import CreatorExportCardShell from "../../../shared/ui/CreatorExportCardShell.tsx";

export default function HtmlExportCard({
  assetIssueNotice,
  capturedCanvas,
  exportFormats,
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
          <button
            key={format}
            type="button"
            onClick={() => onExport(format)}
            disabled={!capturedCanvas}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ backgroundColor: "var(--color-primary-600)" }}
          >
            <Download size={16} />
            {label}
          </button>
        ))}
      </div>
    </CreatorExportCardShell>
  );
}
