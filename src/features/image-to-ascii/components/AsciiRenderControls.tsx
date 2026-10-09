import type { AsciiSettingsCardProps } from "../hooks/useImageToAscii.js";
import NumberField from "../../../shared/ui/NumberField.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";

type AsciiRenderControlsProps = Pick<
  AsciiSettingsCardProps,
  "settings" | "onUpdateSetting"
>;

export default function AsciiRenderControls({
  settings,
  onUpdateSetting,
}: AsciiRenderControlsProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <NumberField
          label="Size Width"
          min={8}
          max={240}
          value={settings.width}
          onChange={(value) => onUpdateSetting("width", value)}
        />
        <NumberField
          label="Size Height"
          min={8}
          max={240}
          value={settings.height}
          onChange={(value) => onUpdateSetting("height", value)}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <NumberField
          label="Scale X"
          min={0.1}
          max={3}
          step={0.1}
          value={settings.scaleX}
          onChange={(value) => onUpdateSetting("scaleX", value)}
        />
        <NumberField
          label="Scale Y"
          min={0.1}
          max={3}
          step={0.1}
          value={settings.scaleY}
          onChange={(value) => onUpdateSetting("scaleY", value)}
        />
      </div>

      <RangeField
        label="Brightness"
        min={0.25}
        max={2}
        step={0.05}
        stepControls
        value={settings.brightness}
        onChange={(value) => onUpdateSetting("brightness", value)}
      />
      <RangeField
        label="Contrast"
        min={0.25}
        max={2}
        step={0.05}
        stepControls
        value={settings.contrast}
        onChange={(value) => onUpdateSetting("contrast", value)}
      />
      <RangeField
        label="Sharpness"
        min={0}
        max={3}
        step={0.1}
        stepControls
        value={settings.sharpness}
        onChange={(value) => onUpdateSetting("sharpness", value)}
      />
      <RangeField
        label="Preview Font Size"
        min={8}
        max={16}
        step={1}
        stepControls
        value={settings.fontSize}
        onChange={(value) => onUpdateSetting("fontSize", value)}
      />
      <RangeField
        label="Line Height"
        min={1}
        max={1.4}
        step={0.05}
        stepControls
        value={settings.lineHeight}
        onChange={(value) => onUpdateSetting("lineHeight", value)}
      />
    </div>
  );
}
