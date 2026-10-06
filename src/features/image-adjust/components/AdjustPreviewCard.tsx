import { Loader2 } from "lucide-react";
import { useState } from "react";
import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";
import CreatorPreviewHeader from "../../../shared/ui/CreatorPreviewHeader.tsx";
import type { AdjustPreviewCardProps } from "../hooks/useImageAdjust.js";
import AdjustEmptyState from "./AdjustEmptyState.tsx";

export default function AdjustPreviewCard({
  fileInputRef,
  hasImage,
  imageFilename,
  inputAccept,
  isAdjusting,
  onFileSelect,
  onImageInputChange,
  onOpenImagePicker,
  onRemoveImage,
  previewCanvasRef,
  sourceCanvas,
}: AdjustPreviewCardProps) {
  const [isDragging, setIsDragging] = useState(false);
  useAnnounceStatus(isAdjusting, "Processing...");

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
        <AdjustEmptyState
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
          <CreatorPreviewHeader
            fileLabel={imageFilename || "adjust-preview"}
            hasReplace
            onOpenPicker={onOpenImagePicker}
            onRemove={onRemoveImage}
          />

          <div className="p-4" style={{ backgroundColor: "var(--bg-tertiary)" }}>
            <div className="relative w-full max-w-full">
              <canvas
                ref={previewCanvasRef}
                className="w-full h-auto block max-h-[640px] object-contain"
              />
              {isAdjusting ? (
                <div
                  className="absolute inset-0 flex items-center justify-center"
                  style={{ backgroundColor: "rgba(15,23,42,0.18)" }}
                >
                  <Loader2
                    size={24}
                    className="animate-spin"
                    style={{ color: "#fff" }}
                  />
                </div>
              ) : null}
            </div>

            {sourceCanvas ? (
              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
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
              </div>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
