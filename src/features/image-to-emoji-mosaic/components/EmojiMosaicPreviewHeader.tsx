import { ImageIcon, Upload, X } from "lucide-react";
import type { EmojiMosaicResult } from "../lib/index.js";

export default function EmojiMosaicPreviewHeader({
  hasImage,
  imageFilename,
  mosaic,
  onOpenImagePicker,
  onPreviewModeChange,
  onRemoveImage,
  previewMode,
  previewModeOptions,
}: {
  hasImage: boolean;
  imageFilename: string;
  mosaic: EmojiMosaicResult | null;
  onOpenImagePicker: () => void;
  onPreviewModeChange: (value: string) => void;
  onRemoveImage: () => void;
  previewMode: string;
  previewModeOptions: Record<string, string>;
}) {
  return (
    <div
      className="flex items-center justify-between gap-3 px-4 py-3 border-b max-sm:flex-wrap"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--bg-tertiary)",
      }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <ImageIcon size={14} style={{ color: "var(--text-tertiary)" }} />
        <span
          className="text-sm truncate"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasImage ? imageFilename : "emoji-mosaic-preview"}
        </span>
      </div>

      <div className="flex items-center gap-2">
        {mosaic && (
          <span
            className="text-xs hidden sm:inline"
            style={{ color: "var(--text-tertiary)" }}
          >
            {mosaic.columns} x {mosaic.rowCount} cells
          </span>
        )}

        <div
          className="flex items-center gap-1 rounded-full border px-1 py-1"
          style={{ borderColor: "var(--border-color)" }}
        >
          {Object.entries(previewModeOptions).map(([value, label]) => {
            const isSelected = previewMode === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => onPreviewModeChange(value)}
                disabled={!hasImage}
                className="px-3 py-1 rounded-full text-xs font-medium transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: isSelected
                    ? "var(--color-primary-600)"
                    : "transparent",
                  color: isSelected ? "#fff" : "var(--text-secondary)",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        {hasImage && (
          <>
            <button
              type="button"
              onClick={onOpenImagePicker}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer border"
              style={{
                borderColor: "var(--border-color)",
                backgroundColor: "var(--card-bg)",
                color: "var(--text-secondary)",
              }}
            >
              <Upload size={14} />
              Replace
            </button>
            <button
              type="button"
              onClick={onRemoveImage}
              className="p-1 rounded-md cursor-pointer border-none"
              style={{
                color: "var(--text-tertiary)",
                backgroundColor: "transparent",
              }}
            >
              <X size={16} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
