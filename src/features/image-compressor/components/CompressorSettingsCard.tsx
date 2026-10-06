import NumberField from "../../../shared/ui/NumberField.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";
import type { CompressorSettingsCardProps } from "../hooks/useImageCompressor.js";

export default function CompressorSettingsCard({
  canResetSettings,
  settings,
  onResetSettings,
  onUpdateSetting,
}: CompressorSettingsCardProps) {
  return (
    <div
      className="rounded-xl border p-5 space-y-5"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <div className="space-y-3">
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
      </div>

      <div
        className="pt-1 border-t space-y-5"
        style={{ borderColor: "var(--border-color)" }}
      >
        <NumberField
          label="Target size (KB)"
          value={settings.targetKB}
          min={1}
          max={20480}
          step={1}
          hint="The search keeps the largest encode that fits this size. If nothing fits, the smallest encode is offered and the result says so."
          onChange={(value) => onUpdateSetting("targetKB", value)}
        />
      </div>
    </div>
  );
}
