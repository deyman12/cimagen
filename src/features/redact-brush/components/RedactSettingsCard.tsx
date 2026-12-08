import { useId } from "react";
import ColorField from "../../../shared/ui/ColorField.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
import type { RedactSettingsCardProps } from "../hooks/useRedactBrush.js";

export default function RedactSettingsCard({
  activeStyle,
  onClearRegions,
  onSolidColorChange,
  onStrengthChange,
  onStyleChange,
  onUndoRegion,
  regionCount,
  solidColor,
  strength,
  styles,
}: RedactSettingsCardProps) {
  const groupId = useId();
  const smallButton =
    "px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all";
  const smallButtonStyle = {
    backgroundColor: "var(--bg-tertiary)",
    color: "var(--text-secondary)",
    borderColor: "var(--border-color)",
  } as const;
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
          Region Style
        </span>
        <div role="group" aria-labelledby={groupId} className="grid grid-cols-3 gap-2">
          {styles.map((style) => {
            const isSelected = activeStyle === style.id;
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => onStyleChange(style.id)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer border outline-none"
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
                {style.label}
              </button>
            );
          })}
        </div>
        {activeStyle !== "solid" && (
          <RangeField
            label={activeStyle === "pixelate" ? "Pixel size" : "Blur strength"}
            value={strength}
            min={2}
            max={24}
            step={1}
            onChange={onStrengthChange}
            hint="Higher hides more detail. Applies to every region of this style, including ones already drawn."
          />
        )}
        {activeStyle === "solid" && (
          <ColorField
            label="Fill color"
            value={solidColor}
            onChange={onSolidColorChange}
          />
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
          {`Regions (${regionCount})`}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onUndoRegion}
            disabled={regionCount === 0}
            className={smallButton}
            style={smallButtonStyle}
          >
            Undo last
          </button>
          <button
            type="button"
            onClick={onClearRegions}
            disabled={regionCount === 0}
            className={smallButton}
            style={smallButtonStyle}
          >
            Clear all
          </button>
        </div>
      </div>
    </div>
  );
}
