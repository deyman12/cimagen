import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { ImageIcon, Loader2 } from "lucide-react";
import type { HeicPreviewCardProps } from "../hooks/useHeicToJpg.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function HeicPreviewCard({
  fileInputRef,
  fileName,
  hasPhoto,
  imageCount,
  inputAccept,
  isDecoding,
  onAcceptFile,
  onFileChange,
  onOpenFilePicker,
  previewSrc,
}: HeicPreviewCardProps) {
  useAnnounceStatus(isDecoding, "Processing...");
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
        void onAcceptFile(event.dataTransfer.files?.[0]);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={inputAccept}
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onFileChange}
      />

      <div
        className="flex items-center justify-between px-4 py-3 border-b"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasPhoto ? fileName : "heic-to-jpg"}
        </span>
        {isDecoding && (
          <Loader2
            size={16}
            className="animate-spin"
            style={{ color: "var(--text-tertiary)" }}
          />
        )}
      </div>

      {hasPhoto && previewSrc ? (
        <div className="p-4 space-y-3" style={{ backgroundColor: "var(--bg-tertiary)" }}>
          <img
            src={previewSrc}
            alt={`Decoded preview of ${fileName}`}
            className="w-full h-auto block max-h-[640px] object-contain rounded-md"
          />
          {imageCount > 1 && (
            <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
              {`This file holds ${imageCount} images; the first one was converted.`}
            </p>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpenFilePicker}
          className="w-full flex flex-col items-center justify-center py-24 border-none cursor-pointer"
          style={{ backgroundColor: "var(--bg-tertiary)", color: "inherit" }}
        >
          <ImageIcon
            size={48}
            style={{ color: "var(--text-tertiary)" }}
            className="mb-3 opacity-40"
          />
          <p className="text-sm m-0" style={{ color: "var(--text-tertiary)" }}>
            {isDecoding
              ? "Decoding the HEIC photo..."
              : "Upload a HEIC or HEIF photo to convert it"}
          </p>
        </button>
      )}
    </div>
  );
}
