import { useId } from "react";
import RangeField from "../../../shared/ui/RangeField.tsx";
import NumberField from "../../../shared/ui/NumberField.tsx";
import EmojiSelect from "./EmojiSelect.tsx";
import type {
  EmojiSelectOption,
  EmojiSettings,
  UpdateEmojiSetting,
} from "../lib/index.js";

export default function EmojiMatchControls({
  matchModeOptions,
  presetOptions,
  settings,
  onUpdateSetting,
}: {
  matchModeOptions: EmojiSelectOption[];
  presetOptions: EmojiSelectOption[];
  settings: EmojiSettings;
  onUpdateSetting: UpdateEmojiSetting;
}) {
  const customSetId = useId();
  return (
    <div className="space-y-4">
      {/* The sibling grid below stays 2-up: Columns/Rows are number fields, and
          only these two carry a prose option description. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <EmojiSelect
          label="Emoji Set"
          value={settings.preset}
          options={presetOptions}
          onChange={(value) => onUpdateSetting("preset", value)}
        />
        <EmojiSelect
          label="Match Mode"
          value={settings.matchMode}
          options={matchModeOptions}
          onChange={(value) => onUpdateSetting("matchMode", value)}
        />
      </div>

      {settings.preset === "custom" && (
        <div>
          <label
            htmlFor={customSetId}
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Custom Emoji Set
          </label>
          <textarea
            id={customSetId}
            rows={3}
            value={settings.customEmojiSet}
            onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) =>
              onUpdateSetting("customEmojiSet", event.target.value)
            }
            className="w-full px-3 py-2 rounded-lg border outline-none resize-y"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <NumberField
          label="Columns"
          min={8}
          max={120}
          value={settings.columns}
          onChange={(value) => onUpdateSetting("columns", value)}
        />
        <NumberField
          label="Rows"
          min={8}
          max={120}
          value={settings.rows}
          disabled={settings.preserveAspectRatio}
          onChange={(value) => onUpdateSetting("rows", value)}
        />
      </div>

      <RangeField
        label="Tile Size"
        value={settings.tileSize}
        min={10}
        max={30}
        step={1}
        stepControls
        onChange={(value) => onUpdateSetting("tileSize", value)}
      />
      <RangeField
        label="Sampling Density"
        value={settings.samplingDensity}
        min={1}
        max={6}
        step={1}
        stepControls
        onChange={(value) => onUpdateSetting("samplingDensity", value)}
      />
      <RangeField
        label="Line Height"
        value={settings.lineHeight}
        min={0.8}
        max={1.4}
        step={0.02}
        stepControls
        onChange={(value) => onUpdateSetting("lineHeight", value)}
      />
    </div>
  );
}
