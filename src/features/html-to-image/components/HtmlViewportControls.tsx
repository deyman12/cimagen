import NumberField from "../../../shared/ui/NumberField.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
import HtmlSelect from "./HtmlSelect.tsx";
import type {
  HtmlHeightPreset,
  HtmlSelectOption,
  HtmlWidthPreset,
} from "../lib/htmlConstants.js";

export type HtmlViewportControlsProps = {
  customHeight: number;
  customWidth: number;
  delay: number;
  heightOptions: Array<HtmlSelectOption<HtmlHeightPreset>>;
  heightPreset: HtmlHeightPreset;
  onCustomHeightChange: (value: number) => void;
  onCustomWidthChange: (value: number) => void;
  onDelayChange: (value: number) => void;
  onHeightPresetChange: (preset: HtmlHeightPreset) => void;
  onPaddingChange: (value: number) => void;
  onScaleFactorChange: (value: number) => void;
  onWidthPresetChange: (preset: HtmlWidthPreset) => void;
  padding: number;
  scaleFactor: number;
  widthOptions: Array<HtmlSelectOption<HtmlWidthPreset>>;
  widthPreset: HtmlWidthPreset;
};

export default function HtmlViewportControls({
  customHeight,
  customWidth,
  delay,
  heightPreset,
  heightOptions,
  onCustomHeightChange,
  onCustomWidthChange,
  onDelayChange,
  onHeightPresetChange,
  onPaddingChange,
  onScaleFactorChange,
  onWidthPresetChange,
  padding,
  scaleFactor,
  widthOptions,
  widthPreset,
}: HtmlViewportControlsProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <HtmlSelect
          label="Viewport preset"
          value={widthPreset}
          options={widthOptions}
          onChange={onWidthPresetChange}
        />
        <HtmlSelect
          label="Viewport height"
          value={heightPreset}
          options={heightOptions}
          onChange={onHeightPresetChange}
        />
      </div>

      {widthPreset === "custom" && (
        <NumberField
          label="Custom width"
          min={320}
          max={2200}
          value={customWidth}
          onChange={onCustomWidthChange}
        />
      )}

      {heightPreset === "custom" && (
        <NumberField
          label="Custom height"
          min={320}
          max={2400}
          value={customHeight}
          onChange={onCustomHeightChange}
        />
      )}

      <RangeField
        label="Scale factor"
        value={scaleFactor}
        min={1}
        max={2}
        step={0.25}
        stepControls
        onChange={onScaleFactorChange}
      />
      <RangeField
        label="Delay render"
        value={delay}
        min={0}
        max={1000}
        step={50}
        stepControls
        onChange={onDelayChange}
      />
      <RangeField
        label="Presentation padding"
        value={padding}
        min={0}
        max={80}
        step={4}
        stepControls
        onChange={onPaddingChange}
      />
    </div>
  );
}
