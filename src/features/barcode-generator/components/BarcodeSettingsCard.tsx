import { useId } from "react";
import RangeField from "../../../shared/ui/RangeField.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";
import Toggle from "../../../shared/ui/Toggle.tsx";
import type { BarcodeSettingsCardProps } from "../hooks/useBarcodeGenerator.js";

export default function BarcodeSettingsCard({
  barHeight,
  canResetSettings,
  moduleWidth,
  showText,
  symbologies,
  symbology,
  onBarHeightChange,
  onModuleWidthChange,
  onResetSettings,
  onShowTextChange,
  onSymbologyChange,
}: BarcodeSettingsCardProps) {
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
          id={groupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Symbology
        </span>
        <div
          role="group"
          aria-labelledby={groupId}
          className="grid grid-cols-2 gap-2"
        >
          {symbologies.map((option) => {
            const isSelected = symbology === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSymbologyChange(option.id)}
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
          {symbology === "ean13"
            ? "EAN-13 takes 12 digits and computes the check digit, or 13 digits and validates it."
            : "CODE128 encodes printable ASCII in set B and latches into set C for digit runs of four or more."}
        </p>
        <RangeField
          label="Bar width"
          value={moduleWidth}
          min={1}
          max={6}
          step={1}
          onChange={onModuleWidthChange}
          format={(value) => `${value}px per module`}
        />
        <RangeField
          label="Bar height"
          value={barHeight}
          min={40}
          max={200}
          step={4}
          onChange={onBarHeightChange}
          format={(value) => `${value}px`}
        />
        <Toggle
          label="Human-readable text"
          description="Print the encoded text under the bars."
          checked={showText}
          onChange={onShowTextChange}
        />
      </div>
    </div>
  );
}
