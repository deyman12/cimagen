import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Download,
  Loader2,
  RotateCcw,
} from "lucide-react";

export type WatermarkEditorHeaderProps = {
  hasImage: boolean;
  isExporting: boolean;
  error: string | null;
  onReset: () => void;
  onExport: () => void;
};

/** Page chrome: back link, reset/export toolbar, title block and error banner. */
export default function WatermarkEditorHeader({
  hasImage,
  isExporting,
  error,
  onReset,
  onExport,
}: WatermarkEditorHeaderProps) {
  return (
    <>
      <div className="flex items-center justify-between mb-6">
        <Link
          to="/"
          className="flex items-center gap-2 text-sm font-medium no-underline transition-colors"
          style={{ color: "var(--text-secondary)" }}
          onMouseEnter={(event) =>
            (event.currentTarget.style.color = "var(--color-primary-500)")
          }
          onMouseLeave={(event) =>
            (event.currentTarget.style.color = "var(--text-secondary)")
          }
        >
          <ArrowLeft size={16} />
          Back
        </Link>

        <div className="flex items-center gap-2">
          <button
            onClick={onReset}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border-none"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-primary)",
            }}
          >
            <RotateCcw size={16} /> Reset
          </button>
          <button
            onClick={onExport}
            disabled={!hasImage || isExporting}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer border-none disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ backgroundColor: "var(--color-primary-600)" }}
          >
            {isExporting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}{" "}
            Export
          </button>
        </div>
      </div>

      <div className="mb-6">
        <h1
          className="text-2xl font-bold mb-1"
          style={{ color: "var(--text-primary)" }}
        >
          Image Watermark Tool
        </h1>
        <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
          A wider offline watermark editor with text, image, template, tiled,
          and batch workflows plus draggable layer positioning.
        </p>
      </div>

      {error && (
        <div
          className="mb-4 flex items-start gap-3 px-4 py-3 rounded-xl text-sm animate-fade-in"
          style={{
            backgroundColor: "rgba(239, 68, 68, 0.08)",
            border: "1px solid rgba(239, 68, 68, 0.2)",
            color: "#ef4444",
          }}
        >
          <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </>
  );
}
