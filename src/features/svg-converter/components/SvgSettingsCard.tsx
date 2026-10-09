import { useId } from "react";

import type { SvgSettingsCardProps } from "../hooks/useSvgConverter.js";
import type { SvgConvertMode } from "../lib/svgConverter.js";
import NumberField from "../../../shared/ui/NumberField.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";

const MODES: SvgConvertMode[] = ["logo", "photo"];

export default function SvgSettingsCard({
  colors,
  detail,
  fitToWidthHeight,
  height,
  mode,
  smoothing,
  width,
  onColorsChange,
  onDetailChange,
  onFitToWidthHeightChange,
  onHeightChange,
  onModeChange,
  onSmoothingChange,
  onWidthChange,
}: SvgSettingsCardProps) {
  // PG-36: the mode buttons are a captioned set, not a labelable control.
  const modeGroupId = useId();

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
        className="space-y-5 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <div>
          <span
            id={modeGroupId}
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Mode
          </span>
          <div
            role="group"
            aria-labelledby={modeGroupId}
            className="grid grid-cols-2 gap-2"
          >
            {MODES.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => onModeChange(value)}
                className="px-3 py-2 rounded-lg text-sm font-medium transition-all border-none cursor-pointer capitalize"
                style={{
                  backgroundColor:
                    mode === value
                      ? "var(--color-primary-600)"
                      : "var(--bg-tertiary)",
                  color: mode === value ? "#fff" : "var(--text-primary)",
                }}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
        <RangeField
          label="Colors"
          min={2}
          max={32}
          value={colors}
          stepControls
          onChange={onColorsChange}
        />
        <RangeField
          label="Smoothing"
          min={0}
          max={10}
          value={smoothing}
          stepControls
          onChange={onSmoothingChange}
        />
        <RangeField
          label="Detail"
          min={1}
          max={10}
          value={detail}
          stepControls
          onChange={onDetailChange}
        />
        <label className="flex min-h-6 items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={fitToWidthHeight}
            onChange={(e) => onFitToWidthHeightChange(e.target.checked)}
          />
          <span style={{ color: "var(--text-secondary)" }}>
            Fit to Width/Height
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            label="Width"
            value={width}
            onChange={onWidthChange}
          />
          <NumberField
            label="Height"
            value={height}
            onChange={onHeightChange}
          />
        </div>
      </div>
    </div>
  );
}
