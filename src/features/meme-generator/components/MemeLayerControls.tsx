import { useId } from "react";
import { Layers3 } from "lucide-react";
import MemeImageControls from "./MemeImageControls.tsx";
import RangeField from "../../../shared/ui/RangeField.tsx";
import MemeStickerControls from "./MemeStickerControls.tsx";
import MemeTextControls from "./MemeTextControls.tsx";
import type {
  MemeLayer,
  MemeRangeField as MemeRangeFieldConfig,
  MemeRangeFieldPatch,
} from "../lib/index.js";

export default function MemeLayerControls({
  layer,
  rangeFields,
  onUpdateLayer,
}: {
  layer: MemeLayer | null | undefined;
  rangeFields: MemeRangeFieldConfig[];
  onUpdateLayer: (layerId: string, patch: Partial<MemeLayer>) => void;
}) {
  const headingId = useId();

  if (!layer) {
    return null;
  }

  return (
    <fieldset
      // A fieldset without a <legend> is an unnamed group; the section title is
      // this component's own heading, so the group points at it.
      aria-labelledby={headingId}
      disabled={layer.lock}
      className={`space-y-4 ${layer.lock ? "opacity-60" : ""}`}
    >
      <div className="flex items-center justify-between gap-3">
        <p
          id={headingId}
          className="text-sm font-medium m-0 flex items-center gap-2"
          style={{ color: "var(--text-secondary)" }}
        >
          <Layers3 size={14} />
          Selected Layer
        </p>
        <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
          {layer.lock ? "Locked" : "Drag, resize, or rotate on preview"}
        </span>
      </div>

      {layer.type === "text" && (
        <MemeTextControls layer={layer} onUpdateLayer={onUpdateLayer} />
      )}

      {layer.type === "sticker" && (
        <MemeStickerControls layer={layer} onUpdateLayer={onUpdateLayer} />
      )}

      {layer.type === "image" && <MemeImageControls layer={layer} />}

      {rangeFields.map((field) => (
        <RangeField
          key={field.key}
          label={field.label}
          min={field.min}
          max={field.max}
          step={field.step}
          format={field.format}
          // NOTE: range keys are always numeric on the layer bag; the cast
          // narrows the permissive index signature back to `number`.
          value={(layer[field.key] as number | undefined) ?? 0}
          onChange={(value) =>
            onUpdateLayer(
              layer.id,
              { [field.key]: value } as MemeRangeFieldPatch,
            )
          }
        />
      ))}
    </fieldset>
  );
}
