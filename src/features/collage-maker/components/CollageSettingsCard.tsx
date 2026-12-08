import { useId } from "react";
import ColorField from "../../../shared/ui/ColorField.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
import type { CollageSettingsCardProps } from "../hooks/useCollageMaker.js";

export default function CollageSettingsCard({
  background,
  gap,
  imageCount,
  layout,
  layouts,
  onBackgroundChange,
  onClearImages,
  onGapChange,
  onLayoutChange,
}: CollageSettingsCardProps) {
  const groupId = useId();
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
          id={groupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Layout
        </span>
        <div role="group" aria-labelledby={groupId} className="grid grid-cols-3 gap-2">
          {layouts.map((option) => {
            const isSelected = layout === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onLayoutChange(option.id)}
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
        <RangeField
          label="Gap"
          value={gap}
          min={0}
          max={60}
          step={2}
          onChange={onGapChange}
          format={(value) => `${value}px`}
          hint="Space between and around the cells, filled with the background color."
        />
        <ColorField
          label="Background"
          value={background}
          onChange={onBackgroundChange}
        />
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {`Images (${imageCount})`}
        </span>
        <button
          type="button"
          onClick={onClearImages}
          disabled={imageCount === 0}
          className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-secondary)",
            borderColor: "var(--border-color)",
          }}
        >
          Clear all
        </button>
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Every image is center-cropped to a square cell, so mixed shapes
          still form a clean grid. Cells are 600px; the canvas grows with
          the layout and the gap.
        </p>
      </div>
    </div>
  );
}
