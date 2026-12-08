import { useId } from "react";

import type { SplitterSettingsCardProps } from "../hooks/useImageSplitter.js";

export default function SplitterSettingsCard({
  activePresetId,
  onPresetChange,
  presets,
}: SplitterSettingsCardProps) {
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
          Split Layout
        </span>
        <div role="group" aria-labelledby={groupId} className="grid grid-cols-2 gap-2">
          {presets.map((preset) => {
            const isSelected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onPresetChange(preset.id)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer border outline-none"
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
                {preset.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Tiles are numbered in reading order — the order a carousel or a
          profile grid consumes them. Edge tiles absorb the rounding, so the
          tiles always reassemble into the full image.
        </p>
      </div>
    </div>
  );
}
