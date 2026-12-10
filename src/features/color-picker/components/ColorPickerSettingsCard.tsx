import { useId } from "react";
import type { ColorPickerSettingsCardProps } from "../hooks/useColorPicker.js";

export default function ColorPickerSettingsCard({
  fileName,
  hasImage,
  history,
  onClearHistory,
  onRemoveImage,
  onSampleSizeChange,
  onSelectHistory,
  sampleSizeId,
  sampleSizes,
}: ColorPickerSettingsCardProps) {
  const sizeGroupId = useId();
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
          id={sizeGroupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Sample size
        </span>
        <div
          role="group"
          aria-labelledby={sizeGroupId}
          className="grid grid-cols-3 gap-2"
        >
          {sampleSizes.map((option) => {
            const isSelected = sampleSizeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSampleSizeChange(option.id)}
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
          Larger samples average the square around the point, which steadies
          the readout on noisy or compressed photos.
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
          {`Sample history (${history.length})`}
        </span>
        {history.length > 0 ? (
          <>
            <div className="flex flex-wrap gap-2">
              {history.map((color, index) => (
                <button
                  key={`${color.hex}-${color.x}-${color.y}-${index}`}
                  type="button"
                  onClick={() => onSelectHistory(index)}
                  aria-label={`Select sampled colour ${color.hex}`}
                  title={color.hex}
                  className="rounded-lg border cursor-pointer p-0 overflow-hidden"
                  style={{
                    width: 40,
                    height: 40,
                    backgroundColor: color.hex,
                    borderColor: "var(--border-color)",
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={onClearHistory}
              className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                color: "var(--text-secondary)",
                borderColor: "var(--border-color)",
              }}
            >
              Clear history
            </button>
          </>
        ) : (
          <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
            Every colour you commit with a click lands here, in order, and
            the strip is what the export downloads.
          </p>
        )}
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasImage ? `Image (${fileName})` : "Image"}
        </span>
        <button
          type="button"
          onClick={onRemoveImage}
          disabled={!hasImage}
          className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-secondary)",
            borderColor: "var(--border-color)",
          }}
        >
          Remove image
        </button>
      </div>
    </div>
  );
}
