import ColorField from "../../../shared/ui/ColorField.tsx";
import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
import EmojiSelect from "./EmojiSelect.tsx";
import type {
  EmojiSelectOption,
  EmojiSettings,
  UpdateEmojiSetting,
} from "../lib/index.js";

export default function EmojiBackgroundControls({
  backgroundOptions,
  settings,
  onUpdateSetting,
}: {
  backgroundOptions: EmojiSelectOption[];
  settings: EmojiSettings;
  onUpdateSetting: UpdateEmojiSetting;
}) {
  return (
    <div className="space-y-4">
      <EmojiSelect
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

      <div className="grid grid-cols-1 gap-3">
        <CreatorCheckbox
          checked={settings.preserveAspectRatio}
          onChange={(value) => onUpdateSetting("preserveAspectRatio", value)}
          label="Preserve aspect ratio"
          description="Automatically keep rows aligned to the source image aspect ratio."
        />
        <CreatorCheckbox
          checked={settings.invertBrightness}
          onChange={(value) => onUpdateSetting("invertBrightness", value)}
          label="Invert brightness"
          description="Flip luminance mapping for more unconventional emoji selection."
        />
        <CreatorCheckbox
          checked={settings.trimEmptyBorders}
          onChange={(value) => onUpdateSetting("trimEmptyBorders", value)}
          label="Trim empty borders"
          description="Remove fully empty rows and columns around the finished mosaic."
        />
      </div>

      <RangeField
        label="Luminance Weight"
        value={settings.luminanceWeight}
        min={0}
        max={1.5}
        step={0.05}
        stepControls
        onChange={(value) => onUpdateSetting("luminanceWeight", value)}
      />
      <RangeField
        label="Brightness Weight"
        value={settings.brightnessWeight}
        min={0}
        max={1.5}
        step={0.05}
        stepControls
        onChange={(value) => onUpdateSetting("brightnessWeight", value)}
      />
      <RangeField
        label="Saturation Weight"
        value={settings.saturationWeight}
        min={0}
        max={1.5}
        step={0.05}
        stepControls
        onChange={(value) => onUpdateSetting("saturationWeight", value)}
      />
    </div>
  );
}
