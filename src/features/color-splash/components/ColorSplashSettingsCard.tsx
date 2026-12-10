import ColorField from "../../../shared/ui/ColorField.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";
import type { ColorSplashSettingsCardProps } from "../hooks/useColorSplash.js";

export default function ColorSplashSettingsCard({
  canResetSettings,
  hueTolerance,
  saturationFloor,
  targetColor,
  onHueToleranceChange,
  onResetSettings,
  onSaturationFloorChange,
  onTargetColorChange,
}: ColorSplashSettingsCardProps) {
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
        <ColorField
          label="Colour to keep"
          value={targetColor}
          onChange={onTargetColorChange}
          hint="Or click the image itself to sample the colour from the photo."
        />
        <RangeField
          label="Hue tolerance"
          value={hueTolerance}
          min={0}
          max={90}
          step={1}
          onChange={onHueToleranceChange}
          format={(value) => `±${value}°`}
        />
        <RangeField
          label="Saturation floor"
          value={saturationFloor}
          min={0}
          max={100}
          step={1}
          onChange={onSaturationFloorChange}
          format={(value) => `${value}%`}
          hint="Pixels paler than this go grey even when their hue matches, so washed-out colours do not leak back in."
        />
      </div>
    </div>
  );
}
