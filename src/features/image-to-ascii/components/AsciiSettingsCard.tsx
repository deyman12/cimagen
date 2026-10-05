import type { AsciiSettingsCardProps } from "../hooks/useImageToAscii.js";
import AsciiBackgroundControls from "./AsciiBackgroundControls.tsx";
import AsciiCharacterControls from "./AsciiCharacterControls.tsx";
import AsciiRenderControls from "./AsciiRenderControls.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";

export default function AsciiSettingsCard({
  backgroundOptions,
  canResetSettings,
  charsetOptions,
  finalAsciiSize,
  settings,
  onUpdateCharset,
  onUpdateCharsetPreset,
  onResetSettings,
  onUpdateSetting,
}: AsciiSettingsCardProps) {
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
        {finalAsciiSize && (
          <div className="flex flex-wrap gap-2">
            <span
              className="px-2.5 py-1 rounded-md text-xs font-medium"
              style={{
                backgroundColor: "rgba(92, 124, 250, 0.08)",
                color: "var(--color-primary-600)",
                border: "1px solid rgba(92, 124, 250, 0.18)",
              }}
            >
              Final ASCII {finalAsciiSize}
            </span>
          </div>
        )}
      </div>

      <div
        className="pt-1 border-t space-y-5"
        style={{ borderColor: "var(--border-color)" }}
      >
        <AsciiRenderControls
          settings={settings}
          onUpdateSetting={onUpdateSetting}
        />
        <AsciiCharacterControls
          charsetOptions={charsetOptions}
          settings={settings}
          onUpdateCharset={onUpdateCharset}
          onUpdateCharsetPreset={onUpdateCharsetPreset}
          onUpdateSetting={onUpdateSetting}
        />
        <AsciiBackgroundControls
          backgroundOptions={backgroundOptions}
          settings={settings}
          onUpdateSetting={onUpdateSetting}
        />
      </div>
    </div>
  );
}
