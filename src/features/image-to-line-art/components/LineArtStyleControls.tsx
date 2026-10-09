import ColorField from "../../../shared/ui/ColorField.tsx";
import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
import LineArtSelect from "./LineArtSelect.tsx";
import type { LineArtSettingUpdater } from "../hooks/useImageToLineArt.js";
import type {
  LineArtBackgroundValue,
  LineArtOption,
  LineArtSettings,
} from "../lib/index.js";

export default function LineArtStyleControls({
  backgroundOptions,
  outputScaleOptions,
  settings,
  onUpdateSetting,
}: {
  backgroundOptions: LineArtOption<LineArtBackgroundValue>[];
  outputScaleOptions: LineArtOption<number>[];
  settings: LineArtSettings;
  onUpdateSetting: LineArtSettingUpdater;
}) {
  return (
    <div className="space-y-4">
      <RangeField
        label="Brightness"
        value={settings.brightness}
        min={0.3}
        max={2}
        step={0.05}
        stepControls
        onChange={(value) => onUpdateSetting("brightness", value)}
      />
      <RangeField
        label="Contrast"
        value={settings.contrast}
        min={0.5}
        max={2}
        step={0.05}
        stepControls
        onChange={(value) => onUpdateSetting("contrast", value)}
      />
      <RangeField
        label="Blur"
        value={settings.blur}
        min={0}
        max={3}
        step={1}
        stepControls
        onChange={(value) => onUpdateSetting("blur", value)}
      />
      <RangeField
        label="Sharpen"
        value={settings.sharpen}
        min={0}
        max={2}
        step={0.1}
        stepControls
        onChange={(value) => onUpdateSetting("sharpen", value)}
      />
      <RangeField
        label="Noise Reduction"
        value={settings.noiseReduction}
        min={0}
        max={2}
        step={1}
        stepControls
        onChange={(value) => onUpdateSetting("noiseReduction", value)}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <LineArtSelect
          label="Background"
          value={settings.background}
          options={backgroundOptions}
          onChange={(value) => onUpdateSetting("background", value)}
        />
        <LineArtSelect
          label="Output Scale"
          value={settings.outputScale}
          options={outputScaleOptions}
          onChange={(value) => onUpdateSetting("outputScale", Number(value))}
        />
      </div>

      {settings.background === "custom" && (
        <ColorField
          label="Custom Background"
          value={settings.customBackground}
          onChange={(value) => onUpdateSetting("customBackground", value)}
        />
      )}

      <div className="grid grid-cols-1 gap-3">
        <CreatorCheckbox
          checked={settings.invert}
          onChange={(value) => onUpdateSetting("invert", value)}
          label="Invert mode"
          description="Swap foreground and background line values for negative-style output."
        />
        <CreatorCheckbox
          checked={settings.autoContrast}
          onChange={(value) => onUpdateSetting("autoContrast", value)}
          label="Auto contrast"
          description="Normalize grayscale range before edge detection for more balanced line extraction."
        />
      </div>
    </div>
  );
}
