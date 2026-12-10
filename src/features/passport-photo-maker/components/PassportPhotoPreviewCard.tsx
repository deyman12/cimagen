import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { ImageIcon, Loader2, X } from "lucide-react";
import type { PassportPreviewCardProps } from "../hooks/usePassportPhotoMaker.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function PassportPhotoPreviewCard({
  cropRect,
  fileInputRef,
  fileName,
  hasImage,
  imageSize,
  imageSrc,
  inputAccept,
  isProcessing,
  modelLabel,
  onDropFile,
  onImageInputChange,
  onOpenImagePicker,
  onRemoveImage,
  resultCanvasRef,
}: PassportPreviewCardProps) {
  useAnnounceStatus(isProcessing, "Processing...");
  const guide =
    cropRect && imageSize
      ? {
          left: `${(cropRect.x / imageSize.width) * 100}%`,
          top: `${(cropRect.y / imageSize.height) * 100}%`,
          width: `${(cropRect.width / imageSize.width) * 100}%`,
          height: `${(cropRect.height / imageSize.height) * 100}%`,
        }
      : null;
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
          {hasImage ? fileName || "portrait" : "passport-preview"}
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

      {hasImage && imageSrc ? (
        <>
          <div
            className="p-4 flex flex-col items-center gap-2"
            style={{ backgroundColor: "var(--bg-tertiary)" }}
          >
            <div className="relative w-full max-w-[420px]">
              <img
                src={imageSrc}
                alt="Uploaded portrait"
                className="w-full h-auto block"
              />
              {guide && (
                <div
                  aria-hidden="true"
                  className="absolute border-2"
                  style={{
                    ...guide,
                    borderColor: "var(--color-primary-500)",
                    boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.45)",
                  }}
                />
              )}
            </div>
            <p
              className="text-xs m-0"
              style={{ color: "var(--text-tertiary)" }}
            >
              Crop guide — the framed area becomes the photo. Move it with
              the position sliders.
            </p>
          </div>
          <div className="p-4 flex flex-col items-center gap-2">
            <div className="relative w-full max-w-[320px]">
              <canvas
                ref={resultCanvasRef}
                className="w-full h-auto block max-h-[480px] object-contain"
              />
              {isProcessing && (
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
            <p
              className="text-xs m-0"
              style={{ color: "var(--text-tertiary)" }}
            >
              {modelLabel
                ? `Background replaced with ${modelLabel} — the same model the Background Remover uses.`
                : "The result appears here once the background is replaced."}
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
            Upload a portrait photo to make a pas foto
          </p>
        </button>
      )}
    </div>
  );
}
