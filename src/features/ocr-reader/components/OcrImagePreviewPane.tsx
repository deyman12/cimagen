import OcrUploadEmptyState from "./OcrUploadEmptyState.tsx";
import type { OcrResultCardProps } from "../hooks/useOcrReader.js";

type OcrImagePreviewPaneProps = Pick<
  OcrResultCardProps,
  | "hasImage"
  | "imageFilename"
  | "imageSrc"
  | "isDragging"
  | "onDragLeave"
  | "onDragOver"
  | "onDrop"
  | "onOpenImagePicker"
>;

export default function OcrImagePreviewPane({
  hasImage,
  imageFilename,
  imageSrc,
  isDragging,
  onDragLeave,
  onDragOver,
  onDrop,
  onOpenImagePicker,
}: OcrImagePreviewPaneProps) {
  return (
    <div
      className="rounded-lg border overflow-hidden"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
      }}
    >
      {hasImage ? (
        <div
          className="p-4 flex items-center justify-center min-h-[320px]"
          style={{ backgroundColor: "var(--bg-tertiary)" }}
        >
          <img
            // NOTE: imageSrc is `string | null`; React omits the attribute for
            // both null and undefined, so `?? undefined` preserves the original
            // rendering (this branch only runs when hasImage is true).
            src={imageSrc ?? undefined}
            alt={imageFilename}
            className="block max-w-full max-h-[420px] h-auto object-contain"
          />
        </div>
      ) : (
        <OcrUploadEmptyState
          isDragging={isDragging}
          onDragLeave={onDragLeave}
          onDragOver={onDragOver}
          onDrop={onDrop}
          onOpenImagePicker={onOpenImagePicker}
        />
      )}
    </div>
  );
}
