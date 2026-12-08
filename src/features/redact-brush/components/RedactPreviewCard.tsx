import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { ImageIcon, Loader2 } from "lucide-react";
import CreatorPreviewHeader from "../../../shared/ui/CreatorPreviewHeader.tsx";
import type { RedactPreviewCardProps } from "../hooks/useRedactBrush.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function RedactPreviewCard({
  fileInputRef,
  hasImage,
  imageFilename,
  inputAccept,
  isRendering,
  onDragEnd,
  onDragMove,
  onDragStart,
  onImageInputChange,
  onOpenImagePicker,
  onRemoveImage,
  overlayCanvasRef,
  previewCanvasRef,
  regionCount,
}: RedactPreviewCardProps) {
  useAnnounceStatus(isRendering, "Processing...");

  const toNormalized = (
    event: React.PointerEvent<HTMLDivElement>,
  ): { x: number; y: number } => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
  };

  return (
    <div
      className="rounded-xl border overflow-hidden relative"
      style={{
        borderColor: "var(--border-color)",
        boxShadow: "var(--card-shadow)",
        backgroundColor: "var(--card-bg)",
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

      <CreatorPreviewHeader
        fileLabel={hasImage ? imageFilename : "redact-preview"}
        hasReplace={hasImage}
        onOpenPicker={onOpenImagePicker}
        onRemove={onRemoveImage}
      />

      {hasImage ? (
        <div
          className="p-4 flex justify-center"
          style={{ backgroundColor: "var(--bg-tertiary)" }}
        >
          <div className="w-full max-w-full">
            <div
              className="relative w-full cursor-crosshair touch-none select-none"
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                const point = toNormalized(event);
                onDragStart(point.x, point.y);
              }}
              onPointerMove={(event) => {
                const point = toNormalized(event);
                onDragMove(point.x, point.y);
              }}
              onPointerUp={() => onDragEnd()}
              onPointerCancel={() => onDragEnd()}
            >
              <canvas
                ref={previewCanvasRef}
                className="w-full h-auto block"
              />
              <canvas
                ref={overlayCanvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none"
              />
              {isRendering && (
                <div
                  className="absolute inset-0 flex items-center justify-center pointer-events-none"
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
            <p
              className="text-xs mt-3 mb-0"
              style={{ color: "var(--text-tertiary)" }}
            >
              {regionCount === 0
                ? "Drag over the image to draw a region over anything that should not be shared."
                : `${regionCount} region${regionCount === 1 ? "" : "s"} marked — drag to add another, or undo from the settings card.`}
            </p>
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
            Upload a screenshot or photo to redact parts of it
          </p>
        </button>
      )}
    </div>
  );
}
