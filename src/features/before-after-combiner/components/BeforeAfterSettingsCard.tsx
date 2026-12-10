import { useId } from "react";
import ColorField from "../../../shared/ui/ColorField.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
import Toggle from "../../../shared/ui/Toggle.tsx";
import type { BeforeAfterSettingsCardProps } from "../hooks/useBeforeAfterCombiner.js";

export default function BeforeAfterSettingsCard({
  afterLabel,
  background,
  beforeLabel,
  divider,
  gap,
  mode,
  modes,
  showLabels,
  onAfterLabelChange,
  onBackgroundChange,
  onBeforeLabelChange,
  onDividerChange,
  onGapChange,
  onModeChange,
  onShowLabelsChange,
}: BeforeAfterSettingsCardProps) {
  const groupId = useId();
  const beforeLabelId = useId();
  const afterLabelId = useId();
  return (
    <div
      className="rounded-xl border p-5 space-y-5"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <div>
        <h2
          className="text-sm font-medium m-0"
          style={{ color: "var(--text-secondary)" }}
        >
          Settings
        </h2>
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          id={groupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Layout
        </span>
        <div
          role="group"
          aria-labelledby={groupId}
          className="grid grid-cols-3 gap-2"
        >
          {modes.map((option) => {
            const isSelected = mode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onModeChange(option.id)}
                className="px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer border outline-none"
                style={{
                  backgroundColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--bg-tertiary)",
                  color: isSelected ? "#ffffff" : "var(--text-secondary)",
                  borderColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--border-color)",
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        {mode === "split" ? (
          <RangeField
            label="Divider position"
            value={divider}
            min={0}
            max={100}
            step={1}
            onChange={onDividerChange}
            format={(value) => `${value}%`}
            hint="Where the after image takes over. The divider line is drawn into the export."
          />
        ) : (
          <>
            <RangeField
              label="Gap"
              value={gap}
              min={0}
              max={60}
              step={2}
              onChange={onGapChange}
              format={(value) => `${value}px`}
              hint="Space between and around the two images, filled with the background color."
            />
            <ColorField
              label="Background"
              value={background}
              onChange={onBackgroundChange}
            />
          </>
        )}
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Labels
        </span>
        <Toggle
          label="Draw labels"
          description="Paint a label pill in the top corner of each side."
          checked={showLabels}
          onChange={onShowLabelsChange}
        />
        {showLabels && (
          <>
            <div>
              <label
                htmlFor={beforeLabelId}
                className="block text-sm font-medium mb-2"
                style={{ color: "var(--text-secondary)" }}
              >
                Before label
              </label>
              <input
                id={beforeLabelId}
                type="text"
                value={beforeLabel}
                onChange={(event) => onBeforeLabelChange(event.target.value)}
                className="w-full px-4 py-3 rounded-xl border text-sm transition-colors focus:outline-none"
                style={{
                  backgroundColor: "var(--input-bg)",
                  borderColor: "var(--border-color)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
            <div>
              <label
                htmlFor={afterLabelId}
                className="block text-sm font-medium mb-2"
                style={{ color: "var(--text-secondary)" }}
              >
                After label
              </label>
              <input
                id={afterLabelId}
                type="text"
                value={afterLabel}
                onChange={(event) => onAfterLabelChange(event.target.value)}
                className="w-full px-4 py-3 rounded-xl border text-sm transition-colors focus:outline-none"
                style={{
                  backgroundColor: "var(--input-bg)",
                  borderColor: "var(--border-color)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          </>
        )}
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Both images are center-cropped to the before image's shape, so the
          pair lines up even when the two shots differ in size.
        </p>
      </div>
    </div>
  );
}
