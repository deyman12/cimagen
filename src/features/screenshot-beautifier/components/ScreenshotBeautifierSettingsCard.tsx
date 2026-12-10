import { useId } from "react";
import ColorField from "../../../shared/ui/ColorField.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
import type { ScreenshotSettingsCardProps } from "../hooks/useScreenshotBeautifier.js";
import type { BackdropMode } from "../lib/screenshotRenderer.js";

const BACKDROP_MODES: Array<{ id: BackdropMode; label: string }> = [
  { id: "solid", label: "Solid" },
  { id: "gradient", label: "Gradient" },
];

const EXPORT_SCALES = [1, 2];

export default function ScreenshotBeautifierSettingsCard({
  backdropColor,
  backdropMode,
  exportScale,
  gradientId,
  gradients,
  hasImage,
  padding,
  radius,
  shadow,
  onBackdropColorChange,
  onBackdropModeChange,
  onExportScaleChange,
  onGradientChange,
  onPaddingChange,
  onRadiusChange,
  onRemoveImage,
  onShadowChange,
}: ScreenshotSettingsCardProps) {
  const backdropGroupId = useId();
  const gradientGroupId = useId();
  const scaleGroupId = useId();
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
          id={backdropGroupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Backdrop
        </span>
        <div
          role="group"
          aria-labelledby={backdropGroupId}
          className="grid grid-cols-2 gap-2"
        >
          {BACKDROP_MODES.map((option) => {
            const isSelected = backdropMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onBackdropModeChange(option.id)}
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
        {backdropMode === "solid" ? (
          <ColorField
            label="Backdrop color"
            value={backdropColor}
            onChange={onBackdropColorChange}
          />
        ) : (
          <>
            <span
              id={gradientGroupId}
              className="block text-sm font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              Gradient preset
            </span>
            <div
              role="group"
              aria-labelledby={gradientGroupId}
              className="grid grid-cols-4 gap-2"
            >
              {gradients.map((preset) => {
                const isSelected = gradientId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onGradientChange(preset.id)}
                    aria-label={`Gradient ${preset.label}`}
                    title={preset.label}
                    className="h-10 rounded-lg cursor-pointer border outline-none"
                    style={{
                      background: `linear-gradient(135deg, ${preset.from}, ${preset.to})`,
                      borderColor: isSelected
                        ? "var(--color-primary-600)"
                        : "var(--border-color)",
                      boxShadow: isSelected
                        ? "0 0 0 2px var(--color-primary-600)"
                        : undefined,
                    }}
                  />
                );
              })}
            </div>
          </>
        )}
        <RangeField
          label="Padding"
          value={padding}
          min={0}
          max={200}
          step={4}
          onChange={onPaddingChange}
          format={(value) => `${value}px`}
          hint="Space between the screenshot and the edge of the backdrop."
        />
        <RangeField
          label="Corner radius"
          value={radius}
          min={0}
          max={48}
          step={2}
          onChange={onRadiusChange}
          format={(value) => `${value}px`}
        />
        <RangeField
          label="Shadow"
          value={shadow}
          min={0}
          max={100}
          step={5}
          onChange={onShadowChange}
          format={(value) => `${value}%`}
          hint="Drop shadow under the screenshot. Set to zero for a flat frame."
        />
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          id={scaleGroupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Export scale
        </span>
        <div
          role="group"
          aria-labelledby={scaleGroupId}
          className="grid grid-cols-2 gap-2"
        >
          {EXPORT_SCALES.map((scale) => {
            const isSelected = exportScale === scale;
            return (
              <button
                key={scale}
                type="button"
                onClick={() => onExportScaleChange(scale)}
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
                {`${scale}x`}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onRemoveImage}
          disabled={!hasImage}
          className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-secondary)",
            borderColor: "var(--border-color)",
          }}
        >
          Remove image
        </button>
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          The backdrop, padding and shadow are drawn at the export scale, so a
          2x export stays sharp instead of stretching the preview.
        </p>
      </div>
    </div>
  );
}
