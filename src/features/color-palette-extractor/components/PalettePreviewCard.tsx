import { Loader2 } from "lucide-react";
import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import type { PalettePreviewCardProps } from "../hooks/useColorPaletteExtractor.js";
import PaletteEmptyState from "./PaletteEmptyState.tsx";
import PaletteImageOverlay from "./PaletteImageOverlay.tsx";
import PaletteResultCard from "./PaletteResultCard.tsx";
import PaletteToolbar from "./PaletteToolbar.tsx";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function PalettePreviewCard({
  copiedColorId,
  fileInputRef,
  hasImage,
  imageFilename,
  imageSrc,
  inputAccept,
  isDragging,
  isProcessing,
  onDragLeave,
  onDragOver,
  onDrop,
  // NOTE (behavior freeze): the hook forwards onFileSelect but this component
  // never consumed it (dead prop in the original), so it is intentionally not
  // destructured here.
  onImageInputChange,
  onOpenImagePicker,
  onRemoveImage,
  onSelectColor,
  onCopyColor,
  overlay,
  result,
  selectedColor,
  selectedColorId,
  showPercentages,
}: PalettePreviewCardProps) {
  useAnnounceStatus(isProcessing, "Processing...");
  return (
    <div
      className="rounded-xl border overflow-hidden relative"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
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
        <PaletteEmptyState
          isDragging={isDragging}
          onDrop={onDrop}
          onOpenImagePicker={onOpenImagePicker}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
        />
      ) : (
        <>
          <PaletteToolbar
            hasImage={hasImage}
            imageFilename={imageFilename}
            onOpenImagePicker={onOpenImagePicker}
            onRemoveImage={onRemoveImage}
            sampleCount={result?.sampleCount}
          />

          <div
            className="p-4"
            style={{ backgroundColor: "var(--bg-tertiary)" }}
          >
            <div className="relative w-fit max-w-full mx-auto">
              {/* imageSrc is a non-null string whenever hasImage is true; the
                  `?? undefined` only satisfies the `src` type for the null arm. */}
              <img
                src={imageSrc ?? undefined}
                alt="Palette source"
                className="block max-w-full max-h-[520px] object-contain"
              />
              <PaletteImageOverlay
                overlay={overlay}
                selectedColor={selectedColor}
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
          </div>

          {result && (
            <PaletteResultCard
              copiedColorId={copiedColorId}
              palette={result.palette}
              selectedColorId={selectedColorId}
              onCopyColor={onCopyColor}
              onSelectColor={onSelectColor}
              showPercentages={showPercentages}
            />
          )}
        </>
      )}
    </div>
  );
}
