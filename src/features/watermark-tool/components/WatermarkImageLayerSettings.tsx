import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";
import CreatorSelect from "../../../shared/ui/CreatorSelect.tsx";
import type { WatermarkLayer } from "../lib/index.js";

export type WatermarkImageLayerSettingsProps = {
  /** An image watermark layer — the page guarantees `type === "image"`. */
  layer: WatermarkLayer;
  /** Patch applied to this layer (bound to `updateLayer(layer.id, …)` by the page). */
  onChange: (patch: Partial<WatermarkLayer>) => void;
};

/** Image layer drawer: transform, blend and flip controls. */
export default function WatermarkImageLayerSettings({
  layer,
  onChange,
}: WatermarkImageLayerSettingsProps) {
  return (
    <div className="space-y-4">
      <p
        className="text-sm font-medium"
        style={{ color: "var(--text-secondary)" }}
      >
        Image Settings
      </p>
      <div className="grid grid-cols-2 gap-4">
        <label
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Scale
          <input
            type="range"
            min="0.2"
            max="3"
            step="0.05"
            value={layer.scale || 1}
            onChange={(event) => onChange({ scale: Number(event.target.value) })}
            className="w-full mt-2"
          />
        </label>
        <label
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Opacity
          <input
            type="range"
            min="0.05"
            max="1"
            step="0.01"
            value={layer.opacity || 1}
            onChange={(event) => onChange({ opacity: Number(event.target.value) })}
            className="w-full mt-2"
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <label
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Rotation
          <input
            type="range"
            min="-45"
            max="45"
            step="1"
            value={layer.rotation || 0}
            onChange={(event) => onChange({ rotation: Number(event.target.value) })}
            className="w-full mt-2"
          />
        </label>
        <CreatorSelect
          label="Blend Mode"
          value={layer.blendMode || "source-over"}
          options={[
            { value: "source-over", label: "Normal" },
            { value: "multiply", label: "Multiply" },
            { value: "overlay", label: "Overlay" },
            { value: "soft-light", label: "Soft Light" },
            { value: "hard-light", label: "Hard Light" },
            { value: "screen", label: "Screen" },
            { value: "darken", label: "Darken" },
            { value: "lighten", label: "Lighten" },
          ]}
          onChange={(value) => onChange({ blendMode: value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <CreatorCheckbox
          checked={layer.flipX || false}
          compact
          label="Flip horizontal"
          onChange={(value) => onChange({ flipX: value })}
        />
        <CreatorCheckbox
          checked={layer.flipY || false}
          compact
          label="Flip vertical"
          onChange={(value) => onChange({ flipY: value })}
        />
      </div>
    </div>
  );
}
