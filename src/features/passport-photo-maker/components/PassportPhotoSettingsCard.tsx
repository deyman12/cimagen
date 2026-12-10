import { useId } from "react";
import RangeField from "../../../shared/ui/RangeField.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";
import type { PassportSettingsCardProps } from "../hooks/usePassportPhotoMaker.js";

export default function PassportPhotoSettingsCard({
  backgroundId,
  backgrounds,
  canResetSettings,
  outputLabel,
  positionX,
  positionY,
  sizeId,
  sizes,
  onBackgroundChange,
  onPositionXChange,
  onPositionYChange,
  onResetSettings,
  onSizeChange,
}: PassportSettingsCardProps) {
  const sizeGroupId = useId();
  const backgroundGroupId = useId();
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
          id={sizeGroupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Photo size
        </span>
        <div
          role="group"
          aria-labelledby={sizeGroupId}
          className="grid grid-cols-3 gap-2"
        >
          {sizes.map((option) => {
            const isSelected = sizeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSizeChange(option.id)}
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
          {`Exports at ${outputLabel}.`}
        </p>
        <span
          id={backgroundGroupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Background
        </span>
        <div
          role="group"
          aria-labelledby={backgroundGroupId}
          className="grid grid-cols-3 gap-2"
        >
          {backgrounds.map((option) => {
            const isSelected = backgroundId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onBackgroundChange(option.id)}
                className="px-3 py-2 rounded-xl text-sm font-medium transition-all cursor-pointer border outline-none flex items-center gap-2 justify-center"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  color: "var(--text-secondary)",
                  borderColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--border-color)",
                  boxShadow: isSelected
                    ? "0 0 0 2px var(--color-primary-600)"
                    : undefined,
                }}
              >
                <span
                  aria-hidden="true"
                  className="w-4 h-4 rounded-full border"
                  style={{
                    backgroundColor: option.value,
                    borderColor: "var(--border-color)",
                  }}
                />
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Crop position
        </span>
        <RangeField
          label="Horizontal"
          value={positionX}
          min={0}
          max={100}
          step={1}
          onChange={onPositionXChange}
          format={(value) => `${value}%`}
        />
        <RangeField
          label="Vertical"
          value={positionY}
          min={0}
          max={100}
          step={1}
          onChange={onPositionYChange}
          format={(value) => `${value}%`}
          hint="Slide the crop window across the part of the photo that does not fit the frame."
        />
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Background replacement runs the same DeepLab model as the
          Background Remover, through the same download consent and browser
          storage. The first run asks before downloading it; nothing is
          fetched just by opening this page.
        </p>
      </div>
    </div>
  );
}
