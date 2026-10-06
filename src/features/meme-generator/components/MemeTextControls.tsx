import { useId } from "react";
import ColorField from "../../../shared/ui/ColorField.tsx";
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
  // PG-36: one rendered instance of this per text layer, so the id has to come
  // from `useId` (a literal would collide the moment a meme has two layers).
  const textFieldId = useId();

  const updateCurrentLayer = (patch: Partial<MemeLayer>) =>
    onUpdateLayer(layer.id, patch);

  return (
    <>
      <div>
        <label
          htmlFor={textFieldId}
          className="block text-sm font-medium mb-2"
          style={{ color: "var(--text-secondary)" }}
        >
          Text
        </label>
        <input
          id={textFieldId}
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
        <ColorField
          label="Text Color"
          value={layer.color}
          fallback="#ffffff"
          onChange={(value) => updateCurrentLayer({ color: value })}
        />

        <ColorField
          label="Stroke Color"
          value={layer.strokeColor}
          onChange={(value) => updateCurrentLayer({ strokeColor: value })}
        />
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
