import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";
import CreatorSelect from "../../../shared/ui/CreatorSelect.tsx";
import { getColorInputValue } from "../lib/index.js";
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
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            {layer.type === "stamp-circle-banner"
              ? "Middle Text"
              : "Secondary Text"}
          </label>
          <input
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
              className="block text-sm font-medium mb-2"
              style={{ color: "var(--text-secondary)" }}
            >
              Top Text
            </label>
            <input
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
              className="block text-sm font-medium mb-2"
              style={{ color: "var(--text-secondary)" }}
            >
              Bottom Text
            </label>
            <input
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
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Font Size
          </label>
          <input
            type="range"
            min="16"
            max="96"
            step="1"
            value={layer.fontSize}
            onChange={(event) => onChange({ fontSize: Number(event.target.value) })}
            className="w-full"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Opacity
          </label>
          <input
            type="range"
            min="0.05"
            max="1"
            step="0.01"
            value={layer.opacity}
            onChange={(event) => onChange({ opacity: Number(event.target.value) })}
            className="w-full"
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Text Color
          </label>
          <input
            type="color"
            value={getColorInputValue(layer.textColor || layer.color, "#ffffff")}
            onChange={(event) =>
              onChange({
                textColor: event.target.value,
                color: event.target.value,
              })
            }
            className="w-full h-10 rounded-lg border outline-none"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
            }}
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Stroke Color
          </label>
          <input
            type="color"
            value={getColorInputValue(layer.strokeColor, "#000000")}
            onChange={(event) => onChange({ strokeColor: event.target.value })}
            className="w-full h-10 rounded-lg border outline-none"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
            }}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Background Color
          </label>
          <input
            type="color"
            value={getColorInputValue(layer.backgroundColor, "#ffffff")}
            onChange={(event) => onChange({ backgroundColor: event.target.value })}
            className="w-full h-10 rounded-lg border outline-none"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
            }}
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Accent / Border
          </label>
          <input
            type="color"
            value={getColorInputValue(
              layer.accentColor || layer.borderColor || layer.stampColor,
              "#5c7cfa",
            )}
            onChange={(event) =>
              onChange({
                accentColor: event.target.value,
                borderColor: event.target.value,
                stampColor: event.target.value,
              })
            }
            className="w-full h-10 rounded-lg border outline-none"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
            }}
          />
        </div>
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
        <label
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Tile Spacing
          <input
            type="range"
            min="48"
            max="180"
            step="2"
            value={layer.spacing || 110}
            onChange={(event) => onChange({ spacing: Number(event.target.value) })}
            className="w-full mt-2"
          />
        </label>
      </div>
      {layer.templateCategory === "Stamp" && (
        <div className="grid grid-cols-2 gap-4">
          <label
            className="block text-sm font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Border Thickness
            <input
              type="range"
              min="1"
              max="12"
              step="1"
              value={layer.borderWidth || 4}
              onChange={(event) =>
                onChange({ borderWidth: Number(event.target.value) })
              }
              className="w-full mt-2"
            />
          </label>
          <label
            className="block text-sm font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Distress Level
            <input
              type="range"
              min="0"
              max="0.6"
              step="0.02"
              value={layer.distressLevel || 0}
              onChange={(event) =>
                onChange({ distressLevel: Number(event.target.value) })
              }
              className="w-full mt-2"
            />
          </label>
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
          <label
            className="block text-sm font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Density
            <input
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={layer.density || 1}
              onChange={(event) => onChange({ density: Number(event.target.value) })}
              className="w-full mt-2"
            />
          </label>
          <label
            className="block text-sm font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Icon Size
            <input
              type="range"
              min="0.4"
              max="2"
              step="0.05"
              value={layer.iconScale || 1}
              onChange={(event) =>
                onChange({ iconScale: Number(event.target.value) })
              }
              className="w-full mt-2"
            />
          </label>
        </div>
      )}
    </div>
  );
}
