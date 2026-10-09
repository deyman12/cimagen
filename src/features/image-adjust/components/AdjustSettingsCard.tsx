import RangeField from "../../../shared/ui/RangeField.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";
import type { AdjustSettings, AdjustSettingsCardProps } from "../hooks/useImageAdjust.js";

type Slider = {
  key: keyof AdjustSettings;
  label: string;
  min: number;
  max: number;
  format: (value: number) => string;
  hint?: string;
};

/** The order of the pipeline, which is also the order the chain applies in. */
const SLIDERS: Slider[] = [
  {
    key: "temperature",
    label: "Temperature",
    min: -100,
    max: 100,
    format: (value) =>
      value === 0 ? "Neutral" : `${value > 0 ? "+" : ""}${value}`,
    hint: "Warm pushes red up and blue down; cool does the opposite. 0 keeps the file's own balance.",
  },
  {
    key: "brightness",
    label: "Brightness",
    min: 0,
    max: 200,
    format: (value) => `${value} %`,
  },
  {
    key: "contrast",
    label: "Contrast",
    min: 0,
    max: 200,
    format: (value) => `${value} %`,
  },
  {
    key: "saturation",
    label: "Saturation",
    min: 0,
    max: 200,
    format: (value) => `${value} %`,
  },
  {
    key: "hue",
    label: "Hue",
    min: -180,
    max: 180,
    format: (value) => `${value} deg`,
  },
];

export default function AdjustSettingsCard({
  canResetSettings,
  settings,
  onResetSettings,
  onUpdateSetting,
}: AdjustSettingsCardProps) {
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
        className="pt-1 border-t space-y-5"
        style={{ borderColor: "var(--border-color)" }}
      >
        {SLIDERS.map((slider) => (
          <RangeField
            key={slider.key}
            label={slider.label}
            value={settings[slider.key]}
            min={slider.min}
            max={slider.max}
            step={1}
            stepControls
            hint={slider.hint}
            format={slider.format}
            onChange={(value) => onUpdateSetting(slider.key, value)}
          />
        ))}
      </div>
    </div>
  );
}
