import { useId } from "react";
import type { MemeLayer } from "../lib/index.js";

export default function MemeStickerControls({
  layer,
  onUpdateLayer,
}: {
  layer: MemeLayer;
  onUpdateLayer: (layerId: string, patch: Partial<MemeLayer>) => void;
}) {
  // One rendered instance per sticker layer, so the id has to come from
  // `useId` — a literal would collide the moment a meme has two stickers.
  const textFieldId = useId();

  return (
    <div>
      <label
        htmlFor={textFieldId}
        className="block text-sm font-medium mb-2"
        style={{ color: "var(--text-secondary)" }}
      >
        Sticker / Emoji
      </label>
      <input
        id={textFieldId}
        type="text"
        // NOTE: `text` is always initialised by the sticker factory; `?? ""`
        // only satisfies the optional type and keeps the input controlled.
        value={layer.text ?? ""}
        onChange={(event) =>
          onUpdateLayer(layer.id, { text: event.target.value })
        }
        className="w-full px-3 py-2 rounded-lg border outline-none"
        style={{
          borderColor: "var(--border-color)",
          backgroundColor: "var(--input-bg)",
          color: "var(--text-primary)",
        }}
      />
    </div>
  );
}
