import { useId } from "react";
import ColorField from "../../../shared/ui/ColorField.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
import type { QrSettingsCardProps } from "../hooks/useQrCodeStudio.js";

export default function QrSettingsCard({
  dark,
  errorLevel,
  levels,
  light,
  onDarkChange,
  onErrorLevelChange,
  onLightChange,
  onSizeChange,
  size,
}: QrSettingsCardProps) {
  const groupId = useId();
  const activeHint = levels.find((level) => level.id === errorLevel)?.hint;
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
          Error Correction
        </span>
        <div role="group" aria-labelledby={groupId} className="grid grid-cols-4 gap-2">
          {levels.map((level) => {
            const isSelected = errorLevel === level.id;
            return (
              <button
                key={level.id}
                type="button"
                onClick={() => onErrorLevelChange(level.id)}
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
                {level.label}
              </button>
            );
          })}
        </div>
        {activeHint && (
          <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
            {activeHint}
          </p>
        )}
        <RangeField
          label="Size"
          value={size}
          min={256}
          max={1024}
          step={32}
          onChange={onSizeChange}
          format={(value) => `${value}px`}
        />
        <ColorField label="Code color" value={dark} onChange={onDarkChange} />
        <ColorField
          label="Background color"
          value={light}
          onChange={onLightChange}
          hint="Keep strong contrast between the two — pale codes on white often fail to scan."
        />
      </div>
    </div>
  );
}
