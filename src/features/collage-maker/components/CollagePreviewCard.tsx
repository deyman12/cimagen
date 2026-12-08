import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { ImageIcon, Loader2, Plus, X } from "lucide-react";
import type { CollagePreviewCardProps } from "../hooks/useCollageMaker.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function CollagePreviewCard({
  fileInputRef,
  hasImages,
  images,
  inputAccept,
  isRendering,
  maxImages,
  onAddFiles,
  onImageInputChange,
  onOpenImagePicker,
  onRemoveImage,
  previewCanvasRef,
}: CollagePreviewCardProps) {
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
        void onAddFiles(event.dataTransfer.files);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={inputAccept}
        multiple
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
          className="text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasImages
            ? `${images.length} of ${maxImages} images`
            : "collage-preview"}
        </span>
        {hasImages && images.length < maxImages && (
          <button
            type="button"
            onClick={onOpenImagePicker}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer border transition-all"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-secondary)",
              borderColor: "var(--border-color)",
            }}
          >
            <Plus size={13} />
            Add images
          </button>
        )}
      </div>

      {hasImages ? (
        <>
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
          <div className="p-4">
            <div className="flex flex-wrap gap-3">
              {images.map((item, index) => (
                <div key={item.id} className="relative">
                  <img
                    src={item.src}
                    alt={`Collage image ${index + 1}: ${item.filename}`}
                    className="w-16 h-16 object-cover rounded-md border block"
                    style={{ borderColor: "var(--border-color)" }}
                  />
                  <button
                    type="button"
                    aria-label={`Remove image ${index + 1}`}
                    onClick={() => onRemoveImage(item.id)}
                    className="absolute -top-2 -right-2 w-5 h-5 flex items-center justify-center rounded-full cursor-pointer border"
                    style={{
                      backgroundColor: "var(--card-bg)",
                      color: "var(--text-secondary)",
                      borderColor: "var(--border-color)",
                    }}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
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
            Upload two or more images to build a collage
          </p>
        </button>
      )}
    </div>
  );
}
