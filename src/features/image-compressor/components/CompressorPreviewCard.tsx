import { ImageIcon, Upload, X } from "lucide-react";
import { useState } from "react";
import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import type { CompressorPreviewCardProps } from "../hooks/useImageCompressor.js";
import CompressorEmptyState from "./CompressorEmptyState.tsx";

function formatBytes(bytes: number | null): string {
  if (bytes === null) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function CompressorPreviewCard({
  fileInputRef,
  hasImage,
  imageFilename,
  imageSrc,
  inputAccept,
  onFileSelect,
  onImageInputChange,
  onOpenImagePicker,
  onRemoveImage,
  originalBytes,
  sourceCanvas,
}: CompressorPreviewCardProps) {
  const [isDragging, setIsDragging] = useState(false);

  return (
    <div
      className="rounded-xl border overflow-hidden"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={inputAccept}
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onImageInputChange}
      />

      {!hasImage ? (
        <CompressorEmptyState
          isDragging={isDragging}
          onOpenImagePicker={onOpenImagePicker}
          onDragLeave={() => setIsDragging(false)}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            onFileSelect(event.dataTransfer.files?.[0] || null);
          }}
        />
      ) : (
        <>
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 border-b"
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
                {imageFilename || "compressor-preview"}
              </span>
            </div>

            <div className="flex items-center gap-2">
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
                aria-label="Remove image"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div
            className="p-4"
            style={{ backgroundColor: "var(--bg-tertiary)" }}
          >
            {imageSrc ? (
              <img
                src={imageSrc}
                alt={imageFilename ? `Preview of ${imageFilename}` : "Image preview"}
                className="block max-w-full h-auto mx-auto"
                style={{ maxHeight: "560px" }}
              />
            ) : (
              <div
                className="flex flex-col items-center justify-center gap-3 min-h-[340px] sm:min-h-[520px]"
                style={{ color: "var(--text-tertiary)" }}
              >
                <ImageIcon size={32} className="opacity-60" />
                <p className="text-sm m-0">Preview unavailable.</p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
              <span
                className="px-2.5 py-1 rounded-md text-xs font-medium"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  color: "var(--text-secondary)",
                  border: "1px solid var(--border-color)",
                }}
              >
                Original {formatBytes(originalBytes)}
              </span>
              {sourceCanvas ? (
                <span
                  className="px-2.5 py-1 rounded-md text-xs font-medium"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    color: "var(--text-secondary)",
                    border: "1px solid var(--border-color)",
                  }}
                >
                  {sourceCanvas.width} x {sourceCanvas.height}
                </span>
              ) : null}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
