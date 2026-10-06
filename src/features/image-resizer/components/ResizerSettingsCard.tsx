import CreatorSelect from "../../../shared/ui/CreatorSelect.tsx";
import NumberField from "../../../shared/ui/NumberField.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";
import Toggle from "../../../shared/ui/Toggle.tsx";
import { CUSTOM_PRESET_ID } from "../lib/resizeMath.js";
import type { ResizerSettingsCardProps } from "../hooks/useImageResizer.js";

export default function ResizerSettingsCard({
  bounds,
  canResetSettings,
  onHeightChange,
  onLockChange,
  onModeChange,
  onPercentChange,
  onPresetChange,
  onResetSettings,
  onWidthChange,
  presets,
  settings,
}: ResizerSettingsCardProps) {
  const isPercent = settings.mode === "percent";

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

      <Toggle
        checked={isPercent}
        description="Scale each file by its own size instead of setting one pair of dimensions."
        label="Scale by percentage"
        onChange={(checked) => onModeChange(checked ? "percent" : "pixels")}
      />

      {isPercent ? (
        <NumberField
          label="Percentage"
          value={settings.percent}
          min={bounds.minPercent}
          max={bounds.maxPercent}
          step={5}
          hint="100 % keeps a file's size. A row that would cross the limit is skipped and says so."
          onChange={onPercentChange}
        />
      ) : (
        <>
          <CreatorSelect
            label="Preset"
            value={settings.presetId}
            options={[
              {
                value: CUSTOM_PRESET_ID,
                label: "Custom",
                description: "The numbers below",
              },
              ...presets.map((preset) => ({
                value: preset.id,
                label: preset.label,
                description: preset.note,
              })),
            ]}
            onChange={onPresetChange}
          />

          <Toggle
            checked={settings.lockAspect}
            description="Height comes from each file's own ratio, so a mixed batch is never stretched."
            label="Keep each shape"
            onChange={onLockChange}
          />

          <NumberField
            label={settings.lockAspect ? "Width (px)" : "Target width (px)"}
            value={settings.width}
            min={bounds.minDimension}
            max={bounds.maxDimension}
            step={1}
            hint={
              settings.lockAspect
                ? "Every file is resized to this width; its height follows its own shape."
                : "Used exactly as written, so files with another ratio are stretched. The rows say which."
            }
            onChange={onWidthChange}
          />

          {settings.lockAspect ? null : (
            <NumberField
              label="Target height (px)"
              value={settings.height}
              min={bounds.minDimension}
              max={bounds.maxDimension}
              step={1}
              onChange={onHeightChange}
            />
          )}
        </>
      )}
    </div>
  );
}
