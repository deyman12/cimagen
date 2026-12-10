import { ImageIcon } from "lucide-react";
import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import type { HistogramPreviewCardProps } from "../hooks/useImageHistogram.js";

export default function HistogramPreviewCard({
  fileInputRef,
  fileName,
  hasImage,
  imageSrc,
  inputAccept,
  onDropFile,
  onImageInputChange,
  onOpenImagePicker,
}: HistogramPreviewCardProps) {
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
        onDropFile(event.dataTransfer.files?.[0] || null);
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
          className="text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasImage ? fileName : "image-histogram"}
        </span>
      </div>

      {hasImage && imageSrc ? (
        <div
          className="p-4"
          style={{ backgroundColor: "var(--bg-tertiary)" }}
        >
          <img
            src={imageSrc}
            alt={`Histogram source: ${fileName}`}
            className="block max-w-full max-h-[420px] object-contain mx-auto rounded-md"
          />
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
            Upload an image to read its histogram
          </p>
        </button>
      )}
    </div>
  );
}
