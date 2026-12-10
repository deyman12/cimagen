import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { ImageIcon, Loader2, X } from "lucide-react";
import type { ScreenshotPreviewCardProps } from "../hooks/useScreenshotBeautifier.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function ScreenshotBeautifierPreviewCard({
  fileInputRef,
  fileName,
  hasImage,
  inputAccept,
  isRendering,
  onDropFile,
  onImageInputChange,
  onOpenImagePicker,
  onRemoveImage,
  previewCanvasRef,
}: ScreenshotPreviewCardProps) {
  useAnnounceStatus(isRendering, "Processing...");
  return (
    <div
      className="rounded-xl border overflow-hidden relative"
      style={{
        borderColor: "var(--border-color)",
        boxShadow: "var(--card-shadow)",
        backgroundColor: "var(--card-bg)",
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        onDropFile(event.dataTransfer.files?.[0]);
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

      <div
        className="flex items-center justify-between px-4 py-3 border-b"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="text-sm font-medium truncate"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasImage ? fileName || "screenshot" : "screenshot-preview"}
        </span>
        {hasImage && (
          <button
            type="button"
            onClick={onRemoveImage}
            aria-label="Remove image"
            className="flex items-center justify-center w-7 h-7 rounded-lg cursor-pointer border transition-all"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-secondary)",
              borderColor: "var(--border-color)",
            }}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {hasImage ? (
        <div
          className="p-4 flex justify-center"
          style={{ backgroundColor: "var(--bg-tertiary)" }}
        >
          <div className="relative w-full max-w-full">
            <canvas
              ref={previewCanvasRef}
              className="w-full h-auto block max-h-[640px] object-contain"
            />
            {isRendering && (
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
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpenImagePicker}
          className="w-full flex flex-col items-center justify-center py-24 border-none cursor-pointer"
          style={{ backgroundColor: "var(--bg-tertiary)", color: "inherit" }}
        >
          <ImageIcon
            size={48}
            style={{ color: "var(--text-tertiary)" }}
            className="mb-3 opacity-40"
          />
          <p className="text-sm m-0" style={{ color: "var(--text-tertiary)" }}>
            Upload a screenshot to place it on a styled backdrop
          </p>
        </button>
      )}
    </div>
  );
}
