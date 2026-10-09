import { useId } from "react";
import ColorField from "../../../shared/ui/ColorField.tsx";
import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";
import CreatorSelect from "../../../shared/ui/CreatorSelect.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
import type { WatermarkLayer } from "../lib/index.js";

export type WatermarkTextLayerSettingsProps = {
  /** A non-image (text/template) layer — the page guarantees `type !== "image"`. */
  layer: WatermarkLayer;
  /** Patch applied to this layer (bound to `updateLayer(layer.id, …)` by the page). */
  onChange: (patch: Partial<WatermarkLayer>) => void;
};

/** Text/template layer drawer: text regions, type styling, tiling, per-category controls. */
export default function WatermarkTextLayerSettings({
  layer,
  onChange,
}: WatermarkTextLayerSettingsProps) {
  // PG-36: four text fields live in this drawer. The main one has no visible
  // caption at all (the `<p>` above it titles the section, not the box), so it
  // gets an `aria-label` rather than invented on-screen copy; the three stamp
  // regions already have captions that only needed attaching.
  const secondaryId = useId();
  const topId = useId();
  const bottomId = useId();

  return (
    <div className="space-y-4">
      <div>
        <p
          className="text-sm font-medium mb-2"
          style={{ color: "var(--text-secondary)" }}
        >
          Layer Settings
        </p>
        {layer.type === "stamp-circle-banner" ? (
          <p
            className="text-xs m-0"
            style={{ color: "var(--text-tertiary)" }}
          >
            This stamp uses 3 separate text regions: top, middle, and bottom.
          </p>
        ) : (
          <textarea
            aria-label="Watermark text"
            rows={3}
            value={layer.text}
            onChange={(event) => onChange({ text: event.target.value })}
            className="w-full px-3 py-2 rounded-lg border outline-none resize-y"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
              color: "var(--text-primary)",
            }}
          />
        )}
      </div>
      {layer.secondaryText !== undefined && (
        <div>
          <label
            htmlFor={secondaryId}
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            {layer.type === "stamp-circle-banner"
              ? "Middle Text"
              : "Secondary Text"}
          </label>
          <input
            id={secondaryId}
            type="text"
            value={layer.secondaryText || ""}
            onChange={(event) => onChange({ secondaryText: event.target.value })}
            className="w-full px-3 py-2 rounded-lg border outline-none"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      )}
      {layer.type === "stamp-circle-banner" && (
        <>
          <div>
            <label
              htmlFor={topId}
              className="block text-sm font-medium mb-2"
              style={{ color: "var(--text-secondary)" }}
            >
              Top Text
            </label>
            <input
              id={topId}
              type="text"
              value={layer.text || ""}
              onChange={(event) => onChange({ text: event.target.value })}
              className="w-full px-3 py-2 rounded-lg border outline-none"
              style={{
                borderColor: "var(--border-color)",
                backgroundColor: "var(--input-bg)",
                color: "var(--text-primary)",
              }}
            />
          </div>
          <div>
            <label
              htmlFor={bottomId}
              className="block text-sm font-medium mb-2"
              style={{ color: "var(--text-secondary)" }}
            >
              Bottom Text
            </label>
            <input
              id={bottomId}
              type="text"
              value={layer.tertiaryText || ""}
              onChange={(event) => onChange({ tertiaryText: event.target.value })}
              className="w-full px-3 py-2 rounded-lg border outline-none"
              style={{
                borderColor: "var(--border-color)",
                backgroundColor: "var(--input-bg)",
                color: "var(--text-primary)",
              }}
            />
          </div>
        </>
      )}
      <div className="grid grid-cols-2 gap-4">
        <RangeField
          label="Font Size"
          min={16}
          max={96}
          step={1}
          stepControls
          value={layer.fontSize || 42}
          onChange={(value) => onChange({ fontSize: value })}
        />
        <RangeField
          label="Opacity"
          min={0.05}
          max={1}
          step={0.01}
          stepControls
          value={layer.opacity ?? 1}
          onChange={(value) => onChange({ opacity: value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <ColorField
          label="Text Color"
          value={layer.textColor || layer.color}
          fallback="#ffffff"
          onChange={(value) => onChange({ textColor: value, color: value })}
        />
        <ColorField
          label="Stroke Color"
          value={layer.strokeColor}
          onChange={(value) => onChange({ strokeColor: value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <ColorField
          label="Background Color"
          value={layer.backgroundColor}
          fallback="#ffffff"
          onChange={(value) => onChange({ backgroundColor: value })}
        />
        <ColorField
          label="Accent / Border"
          value={
            layer.accentColor || layer.borderColor || layer.stampColor
          }
          fallback="#5c7cfa"
          onChange={(value) =>
            onChange({
              accentColor: value,
              borderColor: value,
              stampColor: value,
            })
          }
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <CreatorCheckbox
          checked={layer.tiled || false}
          compact
          label="Tiled watermark"
          onChange={(value) => onChange({ tiled: value })}
        />
        <CreatorSelect
          value={layer.pattern || "diagonal"}
          options={[
            { value: "grid", label: "Grid" },
            { value: "diagonal", label: "Diagonal" },
            { value: "brick", label: "Brick" },
          ]}
          onChange={(value) => onChange({ pattern: value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <RangeField
          label="Rotation"
          min={-45}
          max={45}
          step={1}
          stepControls
          value={layer.rotation || 0}
          onChange={(value) => onChange({ rotation: value })}
        />
        <RangeField
          label="Tile Spacing"
          min={48}
          max={180}
          step={2}
          stepControls
          value={layer.spacing || 110}
          onChange={(value) => onChange({ spacing: value })}
        />
      </div>
      {layer.templateCategory === "Stamp" && (
        <div className="grid grid-cols-2 gap-4">
          <RangeField
            label="Border Thickness"
            min={1}
            max={12}
            step={1}
            value={layer.borderWidth || 4}
            onChange={(value) => onChange({ borderWidth: value })}
          />
          <RangeField
            label="Distress Level"
            min={0}
            max={0.6}
            step={0.02}
            value={layer.distressLevel || 0}
            onChange={(value) => onChange({ distressLevel: value })}
          />
          <CreatorCheckbox
            checked={layer.doubleBorder || false}
            compact
            label="Double border"
            onChange={(value) => onChange({ doubleBorder: value })}
          />
          <CreatorCheckbox
            checked={layer.distressed || false}
            compact
            label="Distressed texture"
            onChange={(value) => onChange({ distressed: value })}
          />
        </div>
      )}
      {(layer.templateCategory === "Social Media" ||
        layer.templateCategory === "Pattern") && (
        <div className="grid grid-cols-2 gap-4">
          <RangeField
            label="Density"
            min={0.5}
            max={2}
            step={0.1}
            value={layer.density || 1}
            onChange={(value) => onChange({ density: value })}
          />
          <RangeField
            label="Icon Size"
            min={0.4}
            max={2}
            step={0.05}
            value={layer.iconScale || 1}
            onChange={(value) => onChange({ iconScale: value })}
          />
        </div>
      )}
    </div>
  );
}
