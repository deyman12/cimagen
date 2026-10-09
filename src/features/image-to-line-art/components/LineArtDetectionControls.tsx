import RangeField from "../../../shared/ui/RangeField.tsx";
import LineArtSelect from "./LineArtSelect.tsx";
import type { LineArtSettingUpdater } from "../hooks/useImageToLineArt.js";
import type {
  LineArtMode,
  LineArtOption,
  LineArtSettings,
  LineArtThickness,
} from "../lib/index.js";

export default function LineArtDetectionControls({
  modeOptions,
  settings,
  thicknessOptions,
  onUpdateSetting,
}: {
  modeOptions: LineArtOption<LineArtMode>[];
  settings: LineArtSettings;
  thicknessOptions: LineArtOption<LineArtThickness>[];
  onUpdateSetting: LineArtSettingUpdater;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <LineArtSelect
          label="Detection Mode"
          value={settings.mode}
          options={modeOptions}
          onChange={(value) => onUpdateSetting("mode", value)}
        />
        <LineArtSelect
          label="Thickness"
          value={settings.thickness}
          options={thicknessOptions}
          onChange={(value) => onUpdateSetting("thickness", value)}
        />
      </div>

      <RangeField
        label="Threshold"
        value={settings.threshold}
        min={0}
        max={255}
        step={1}
        stepControls
        onChange={(value) => onUpdateSetting("threshold", value)}
      />
      <RangeField
        label="Low Threshold"
        value={settings.lowThreshold}
        min={0}
        max={255}
        step={1}
        stepControls
        onChange={(value) => onUpdateSetting("lowThreshold", value)}
      />
      <RangeField
        label="High Threshold"
        value={settings.highThreshold}
        min={0}
        max={255}
        step={1}
        stepControls
        onChange={(value) => onUpdateSetting("highThreshold", value)}
      />
      <RangeField
        label="Edge Strength"
        value={settings.edgeStrength}
        min={0.5}
        max={2}
        step={0.05}
        stepControls
        onChange={(value) => onUpdateSetting("edgeStrength", value)}
      />
      <RangeField
        label="Cleanup Level"
        value={settings.cleanupLevel}
        min={0}
        max={3}
        step={1}
        stepControls
        onChange={(value) => onUpdateSetting("cleanupLevel", value)}
      />
    </div>
  );
}
