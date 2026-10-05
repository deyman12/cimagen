import AnsiBackgroundControls from "./AnsiBackgroundControls.tsx";
import AnsiColorControls from "./AnsiColorControls.tsx";
import AnsiRenderControls from "./AnsiRenderControls.tsx";
import AnsiThemeSwitch from "./AnsiThemeSwitch.tsx";
import ResetSettingsButton from "../../../shared/ui/ResetSettingsButton.tsx";
import type { AnsiSettingsCardProps } from "../hooks/useImageToAnsiArt.js";

// NOTE (behavior freeze): the view model also provides blockCharacterOptions
// and columnPresets, which this card intentionally ignores (see hook NOTE).
export default function AnsiSettingsCard({
  backgroundOptions,
  canResetSettings,
  colorModeOptions,
  charsetPresetOptions,
  outputFormatOptions,
  renderModeOptions,
  settings,
  onResetSettings,
  onUpdateSetting,
}: AnsiSettingsCardProps) {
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
        <AnsiRenderControls
          charsetPresetOptions={charsetPresetOptions}
          renderModeOptions={renderModeOptions}
          settings={settings}
          onUpdateSetting={onUpdateSetting}
        />

        <AnsiColorControls
          backgroundOptions={backgroundOptions}
          colorModeOptions={colorModeOptions}
          outputFormatOptions={outputFormatOptions}
          settings={settings}
          onUpdateSetting={onUpdateSetting}
        />

        <AnsiThemeSwitch
          theme={settings.terminalTheme}
          onChange={(value) => onUpdateSetting("terminalTheme", value)}
        />

        <AnsiBackgroundControls
          settings={settings}
          onUpdateSetting={onUpdateSetting}
        />
      </div>
    </div>
  );
}
