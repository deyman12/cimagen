import { useId } from "react";
import RangeField from "../../../shared/ui/RangeField.tsx";
import Toggle from "../../../shared/ui/Toggle.tsx";
import type { GifSettingsCardProps } from "../hooks/useGifMaker.js";

export default function GifSettingsCard({
  delayMs,
  frameCount,
  loop,
  onClearFrames,
  onDelayChange,
  onLoopChange,
  onSizeChange,
  sizeId,
  sizes,
}: GifSettingsCardProps) {
  const groupId = useId();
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
        <RangeField
          label="Frame delay"
          value={delayMs}
          min={100}
          max={2000}
          step={50}
          onChange={onDelayChange}
          format={(value) => `${value}ms`}
          hint="How long each frame stays on screen."
        />
        <span
          id={groupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Output size
        </span>
        <div
          role="group"
          aria-labelledby={groupId}
          className="grid grid-cols-3 gap-2"
        >
          {sizes.map((option) => {
            const isSelected = sizeId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSizeChange(option.id)}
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
        <Toggle
          label="Loop forever"
          description="Turn off to play the animation once and stop on the last frame."
          checked={loop}
          onChange={onLoopChange}
        />
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {`Frames (${frameCount})`}
        </span>
        <button
          type="button"
          onClick={onClearFrames}
          disabled={frameCount === 0}
          className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-secondary)",
            borderColor: "var(--border-color)",
          }}
        >
          Clear all
        </button>
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Frames play in upload order. The first frame sets the GIF's
          shape; later frames are center-cropped to fit it, and the size
          cap only ever scales down.
        </p>
      </div>
    </div>
  );
}
