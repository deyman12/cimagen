import LineArtDetectionControls from "./LineArtDetectionControls.tsx";
import LineArtQuickModes from "./LineArtQuickModes.tsx";
import LineArtStyleControls from "./LineArtStyleControls.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";
import type { LineArtSettingsCardProps } from "../hooks/useImageToLineArt.js";

export default function LineArtSettingsCard({
  edgeCoverage,
  activeQuickMode,
  backgroundOptions,
  canResetSettings,
  modeOptions,
  outputScaleOptions,
  quickModes,
  settings,
  thicknessOptions,
  onApplyQuickMode,
  onResetSettings,
  onUpdateSetting,
}: LineArtSettingsCardProps) {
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

        {edgeCoverage != null && (
          <div className="flex flex-wrap gap-2">
            <span
              className="px-2.5 py-1 rounded-md text-xs font-medium"
              style={{
                backgroundColor: "rgba(92, 124, 250, 0.08)",
                color: "var(--color-primary-600)",
                border: "1px solid rgba(92, 124, 250, 0.18)",
              }}
            >
              Edge coverage {(edgeCoverage * 100).toFixed(1)}%
            </span>
          </div>
        )}
      </div>

      <div
        className="pt-1 border-t space-y-5"
        style={{ borderColor: "var(--border-color)" }}
      >
        <LineArtQuickModes
          activeQuickMode={activeQuickMode}
          quickModes={quickModes}
          onApplyQuickMode={onApplyQuickMode}
        />

        <LineArtDetectionControls
          modeOptions={modeOptions}
          settings={settings}
          thicknessOptions={thicknessOptions}
          onUpdateSetting={onUpdateSetting}
        />

        <LineArtStyleControls
          backgroundOptions={backgroundOptions}
          outputScaleOptions={outputScaleOptions}
          settings={settings}
          onUpdateSetting={onUpdateSetting}
        />
      </div>
    </div>
  );
}
