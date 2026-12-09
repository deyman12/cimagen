import { useId } from "react";
import type { PdfToImageSettingsCardProps } from "../hooks/usePdfToImage.js";

export default function PdfToImageSettingsCard({
  fileName,
  format,
  formats,
  hasDocument,
  onClearDocument,
  onFormatChange,
  onScaleChange,
  scaleId,
  scales,
}: PdfToImageSettingsCardProps) {
  const formatGroupId = useId();
  const scaleGroupId = useId();
  return (
    <div
      className="rounded-xl border p-5 space-y-5"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <div>
        <h2
          className="text-sm font-medium m-0"
          style={{ color: "var(--text-secondary)" }}
        >
          Settings
        </h2>
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          id={formatGroupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Image format
        </span>
        <div
          role="group"
          aria-labelledby={formatGroupId}
          className="grid grid-cols-2 gap-2"
        >
          {formats.map((option) => {
            const isSelected = format === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onFormatChange(option.id)}
                className="px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer border outline-none"
                style={{
                  backgroundColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--bg-tertiary)",
                  color: isSelected ? "#ffffff" : "var(--text-secondary)",
                  borderColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--border-color)",
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <span
          id={scaleGroupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Render scale
        </span>
        <div
          role="group"
          aria-labelledby={scaleGroupId}
          className="grid grid-cols-4 gap-2"
        >
          {scales.map((option) => {
            const isSelected = scaleId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onScaleChange(option.id)}
                className="px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer border outline-none"
                style={{
                  backgroundColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--bg-tertiary)",
                  color: isSelected ? "#ffffff" : "var(--text-secondary)",
                  borderColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--border-color)",
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          The scale is measured against the page's own size in points: 72
          DPI renders one pixel per point, and each step up multiplies the
          pixel dimensions.
        </p>
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasDocument ? `Document (${fileName})` : "Document"}
        </span>
        <button
          type="button"
          onClick={onClearDocument}
          disabled={!hasDocument}
          className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-secondary)",
            borderColor: "var(--border-color)",
          }}
        >
          Remove PDF
        </button>
      </div>
    </div>
  );
}
