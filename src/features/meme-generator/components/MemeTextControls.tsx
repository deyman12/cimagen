import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";
import CreatorSelect from "../../../shared/ui/CreatorSelect.tsx";
import { MEME_FONTS, type MemeLayer } from "../lib/index.js";

export default function MemeTextControls({
  layer,
  onUpdateLayer,
}: {
  layer: MemeLayer;
  onUpdateLayer: (layerId: string, patch: Partial<MemeLayer>) => void;
}) {
  const updateCurrentLayer = (patch: Partial<MemeLayer>) =>
    onUpdateLayer(layer.id, patch);

  return (
    <>
      <div>
        <label
          className="block text-sm font-medium mb-2"
          style={{ color: "var(--text-secondary)" }}
        >
          Text
        </label>
        <input
          type="text"
          // NOTE: text/fontFamily/color are always initialised by the factory;
          // the `??` fallbacks only satisfy the optional types.
          value={layer.text ?? ""}
          onChange={(event) => updateCurrentLayer({ text: event.target.value })}
          className="w-full px-3 py-2 rounded-lg border outline-none"
          style={{
            borderColor: "var(--border-color)",
            backgroundColor: "var(--input-bg)",
            color: "var(--text-primary)",
          }}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <CreatorSelect
          label="Font"
          value={layer.fontFamily ?? ""}
          options={MEME_FONTS.map((font) => ({ value: font, label: font }))}
          onChange={(value) => updateCurrentLayer({ fontFamily: value })}
        />

        <CreatorSelect
          label="Alignment"
          value={layer.align ?? ""}
          options={[
            { value: "left", label: "Left" },
            { value: "center", label: "Center" },
            { value: "right", label: "Right" },
          ]}
          onChange={(value) => updateCurrentLayer({ align: value })}
        />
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
            value={layer.color ?? "#ffffff"}
            onChange={(event) =>
              updateCurrentLayer({ color: event.target.value })
            }
            className="w-full h-10 rounded-lg border outline-none"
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
            Stroke Color
          </label>
          <input
            type="color"
            value={layer.strokeColor || "#000000"}
            onChange={(event) =>
              updateCurrentLayer({ strokeColor: event.target.value })
            }
            className="w-full h-10 rounded-lg border outline-none"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--input-bg)",
            }}
          />
        </div>
      </div>

      <CreatorCheckbox
        checked={layer.autoSize ?? false}
        compact
        label="Auto font resize"
        onChange={(value) => updateCurrentLayer({ autoSize: value })}
      />
    </>
  );
}
