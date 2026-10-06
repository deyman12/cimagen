import { Eye, EyeOff, Layers3, Lock, Trash2 } from "lucide-react";
import type { WatermarkLayer } from "../lib/index.js";

export type WatermarkLayerListProps = {
  layers: WatermarkLayer[];
  selectedLayerId: string | null;
  onSelect: (layerId: string) => void;
  onToggleHidden: (layer: WatermarkLayer) => void;
  onToggleLock: (layer: WatermarkLayer) => void;
  onDelete: (layerId: string) => void;
};

/** Selectable layer list with per-row visibility, lock and delete controls. */
export default function WatermarkLayerList({
  layers,
  selectedLayerId,
  onSelect,
  onToggleHidden,
  onToggleLock,
  onDelete,
}: WatermarkLayerListProps) {
  return (
    <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
      {layers.map((layer) => {
        const layerLabel =
          layer.type === "image"
            ? "Image watermark"
            : layer.templateLabel || layer.text || "Text layer";
        return (
          <div
            key={layer.id}
            role="button"
            tabIndex={0}
            // The icon buttons below would otherwise fold into this row's
            // name-from-content ("CONFIDENTIAL Lock layer Remove layer").
            aria-label={layerLabel}
            onClick={() => onSelect(layer.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(layer.id);
              }
            }}
            className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left cursor-pointer border"
            style={{
              borderColor:
                selectedLayerId === layer.id
                  ? "var(--color-primary-500)"
                  : "var(--border-color)",
              backgroundColor:
                selectedLayerId === layer.id
                  ? "rgba(92,124,250,0.06)"
                  : "var(--bg-secondary)",
              color: "var(--text-secondary)",
            }}
          >
            <span
              className="min-w-0 truncate text-sm flex items-center gap-2"
              style={{ opacity: layer.hidden ? 0.45 : 1 }}
            >
              <Layers3 size={14} />
              {layerLabel}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleHidden(layer);
                }}
                className="flex min-h-6 min-w-6 items-center justify-center border-none bg-transparent cursor-pointer"
                aria-label={layer.hidden ? "Show layer" : "Hide layer"}
                style={{
                  color: layer.hidden
                    ? "var(--text-tertiary)"
                    : "var(--color-primary-600)",
                }}
              >
                {layer.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleLock(layer);
                }}
                className="flex min-h-6 min-w-6 items-center justify-center border-none bg-transparent cursor-pointer"
                aria-label={layer.lock ? "Unlock layer" : "Lock layer"}
                style={{
                  color: layer.lock
                    ? "var(--color-primary-600)"
                    : "var(--text-tertiary)",
                }}
              >
                <Lock size={14} />
              </button>
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  onDelete(layer.id);
                }}
                className="flex min-h-6 min-w-6 items-center justify-center border-none bg-transparent cursor-pointer"
                aria-label="Remove layer"
                style={{ color: "#ef4444" }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
