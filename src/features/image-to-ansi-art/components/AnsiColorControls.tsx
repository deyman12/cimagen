import ColorField from "../../../shared/ui/ColorField.tsx";
import AnsiSelect from "./AnsiSelect.tsx";
import type { AnsiSettingsCardProps } from "../hooks/useImageToAnsiArt.js";
import type { AnsiSettings } from "../lib/ansiConstants.js";

export default function AnsiColorControls({
  backgroundOptions,
  colorModeOptions,
  outputFormatOptions,
  settings,
  onUpdateSetting,
}: {
  backgroundOptions: AnsiSettingsCardProps["backgroundOptions"];
  colorModeOptions: AnsiSettingsCardProps["colorModeOptions"];
  outputFormatOptions: AnsiSettingsCardProps["outputFormatOptions"];
  settings: AnsiSettings;
  onUpdateSetting: AnsiSettingsCardProps["onUpdateSetting"];
}) {
  return (
    <div className="space-y-4">
      <AnsiSelect
        label="Color Mode"
        value={settings.colorMode}
        options={colorModeOptions}
        onChange={(value) => onUpdateSetting("colorMode", value)}
      />
      <AnsiSelect
        label="Background"
        value={settings.background}
        options={backgroundOptions}
        onChange={(value) => onUpdateSetting("background", value)}
      />
      <AnsiSelect
        label="Output Format"
        value={settings.outputFormat}
        options={outputFormatOptions}
        onChange={(value) => onUpdateSetting("outputFormat", value)}
      />

      {settings.background === "custom" && (
        <ColorField
          label="Custom Background"
          value={settings.customBackground}
          onChange={(value) => onUpdateSetting("customBackground", value)}
        />
      )}
    </div>
  );
}
