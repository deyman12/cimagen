import { useId } from "react";

import type { PixelSettings } from "../lib/index.js";

interface PixelQuickControlsProps {
  colorCountOptions: number[];
  outputScaleOptions: Array<{
    value: number;
    label: string;
    description: string;
  }>;
  pixelSizeOptions: number[];
  settings: PixelSettings;
  onUpdateSetting: <K extends keyof PixelSettings>(
    key: K,
    value: PixelSettings[K],
  ) => void;
}

export default function PixelQuickControls({
  colorCountOptions,
  outputScaleOptions,
  pixelSizeOptions,
  settings,
  onUpdateSetting,
}: PixelQuickControlsProps) {
  // PG-36: three captioned sets of toggle buttons, none of them nameable by a
  // `<label>`. Each set gets the group association instead.
  const pixelSizeId = useId();
  const colorCountId = useId();
  const outputScaleId = useId();

  return (
    <div className="space-y-4">
      <div>
        <span
          id={pixelSizeId}
          className="block text-sm font-medium mb-2"
          style={{ color: "var(--text-secondary)" }}
        >
          Pixel Size
        </span>
        <div
          role="group"
          aria-labelledby={pixelSizeId}
          className="grid grid-cols-5 gap-2"
        >
          {pixelSizeOptions.map((value) => {
            const isSelected = settings.pixelSize === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => onUpdateSetting("pixelSize", value)}
                className="px-0 py-2 rounded-lg text-sm font-medium cursor-pointer border"
                style={{
                  borderColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--border-color)",
                  backgroundColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--bg-tertiary)",
                  color: isSelected ? "#fff" : "var(--text-secondary)",
                }}
              >
                {value}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span
          id={colorCountId}
          className="block text-sm font-medium mb-2"
          style={{ color: "var(--text-secondary)" }}
        >
          Color Count
        </span>
        <div
          role="group"
          aria-labelledby={colorCountId}
          className="grid grid-cols-6 gap-2"
        >
          {colorCountOptions.map((value) => {
            const isSelected = settings.colorCount === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => onUpdateSetting("colorCount", value)}
                className="px-0 py-2 rounded-lg text-sm font-medium cursor-pointer border"
                style={{
                  borderColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--border-color)",
                  backgroundColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--bg-tertiary)",
                  color: isSelected ? "#fff" : "var(--text-secondary)",
                }}
              >
                {value}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span
          id={outputScaleId}
          className="block text-sm font-medium mb-2"
          style={{ color: "var(--text-secondary)" }}
        >
          Output Scale
        </span>
        <div
          role="group"
          aria-labelledby={outputScaleId}
          className="grid grid-cols-5 gap-2"
        >
          {outputScaleOptions.map((option) => {
            const isSelected = settings.outputScale === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => onUpdateSetting("outputScale", option.value)}
                className="px-0 py-2 rounded-lg text-sm font-medium cursor-pointer border"
                style={{
                  borderColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--border-color)",
                  backgroundColor: isSelected
                    ? "var(--color-primary-600)"
                    : "var(--bg-tertiary)",
                  color: isSelected ? "#fff" : "var(--text-secondary)",
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
