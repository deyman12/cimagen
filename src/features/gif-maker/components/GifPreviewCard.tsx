import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { ImageIcon, Loader2, Plus, X } from "lucide-react";
import type { GifPreviewCardProps } from "../hooks/useGifMaker.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function GifPreviewCard({
  fileInputRef,
  frames,
  hasFrames,
  inputAccept,
  isRendering,
  maxFrames,
  onAddFiles,
  onImageInputChange,
  onOpenImagePicker,
  onPasteInputChange,
  onRemoveFrame,
  pasteInputRef,
  previewCanvasRef,
}: GifPreviewCardProps) {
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
      <input
        ref={pasteInputRef}
        type="file"
        accept={inputAccept}
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onPasteInputChange}
      />

      <div
        className="flex items-center justify-between px-4 py-3 border-b"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasFrames
            ? `${frames.length} of ${maxFrames} frames`
            : "gif-maker"}
        </span>
        {hasFrames && frames.length < maxFrames && (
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
            Add frames
          </button>
        )}
      </div>

      {hasFrames ? (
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
              {frames.map((item, index) => (
                <div key={item.id} className="relative">
                  <img
                    src={item.src}
                    alt={`GIF frame ${index + 1}: ${item.filename}`}
                    className="w-16 h-16 object-cover rounded-md border block"
                    style={{ borderColor: "var(--border-color)" }}
                  />
                  <button
                    type="button"
                    aria-label={`Remove frame ${index + 1}`}
                    onClick={() => onRemoveFrame(item.id)}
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
            <p className="text-xs mt-3 m-0" style={{ color: "var(--text-tertiary)" }}>
              The preview shows the first frame at the output size; every
              frame is center-cropped to that shape in the GIF.
            </p>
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
            Upload images to build an animated GIF, or paste one
          </p>
        </button>
      )}
    </div>
  );
}
