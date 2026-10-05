import type { AsciiSettingsCardProps } from "../hooks/useImageToAscii.js";
import ColorField from "../../../shared/ui/ColorField.tsx";
import AsciiSelect from "./AsciiSelect.tsx";

type AsciiBackgroundControlsProps = Pick<
  AsciiSettingsCardProps,
  "backgroundOptions" | "settings" | "onUpdateSetting"
>;

export default function AsciiBackgroundControls({
  backgroundOptions,
  settings,
  onUpdateSetting,
}: AsciiBackgroundControlsProps) {
  return (
    <div className="space-y-4">
      <AsciiSelect
        label="Background"
        value={settings.background}
        options={backgroundOptions}
        onChange={(value) => onUpdateSetting("background", value)}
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
