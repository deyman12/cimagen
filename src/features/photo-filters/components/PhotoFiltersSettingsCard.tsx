import { useId } from "react";
import RangeField from "../../../shared/ui/RangeField.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";
import type { PhotoFiltersSettingsCardProps } from "../hooks/usePhotoFilters.js";

export default function PhotoFiltersSettingsCard({
  canResetSettings,
  intensity,
  presetId,
  presets,
  onIntensityChange,
  onPresetChange,
  onResetSettings,
}: PhotoFiltersSettingsCardProps) {
  const presetGroupId = useId();
  return (
    <div
      className="rounded-xl border p-5 space-y-5"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          className="text-sm font-medium m-0"
          style={{ color: "var(--text-secondary)" }}
        >
          Settings
        </h2>
        <ResetSettingsButton
          disabled={!canResetSettings}
          onReset={onResetSettings}
        />
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          id={presetGroupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Preset
        </span>
        <div
          role="group"
          aria-labelledby={presetGroupId}
          className="grid grid-cols-3 gap-2"
        >
          {presets.map((option) => {
            const isSelected = presetId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onPresetChange(option.id)}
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
          label="Intensity"
          value={intensity}
          min={0}
          max={100}
          step={1}
          onChange={onIntensityChange}
          format={(value) => `${value}%`}
          hint="Blend the preset back toward the original photo."
        />
      </div>
    </div>
  );
}
