import RangeField from "../../../shared/ui/RangeField.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";
import type { BackgroundBlurSettingsCardProps } from "../hooks/useBackgroundBlur.js";

export default function BackgroundBlurSettingsCard({
  blurStrength,
  canResetSettings,
  dim,
  onBlurStrengthChange,
  onDimChange,
  onResetSettings,
}: BackgroundBlurSettingsCardProps) {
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
        <RangeField
          label="Blur strength"
          value={blurStrength}
          min={0}
          max={100}
          step={1}
          onChange={onBlurStrengthChange}
          format={(value) => `${value}%`}
        />
        <RangeField
          label="Background dim"
          value={dim}
          min={0}
          max={70}
          step={1}
          onChange={onDimChange}
          format={(value) => `${value}%`}
          hint="Darken the blurred background so the subject stands further forward."
        />
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Segmentation runs the same DeepLab model as the Background
          Remover, through the same download consent and browser storage.
          The first run asks before downloading it; nothing is fetched
          just by opening this page.
        </p>
      </div>
    </div>
  );
}
