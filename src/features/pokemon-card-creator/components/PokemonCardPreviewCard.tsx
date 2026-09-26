import { ImageIcon, Loader2 } from "lucide-react";
import CreatorPreviewHeader from "../../../shared/ui/CreatorPreviewHeader.tsx";
import type { PokemonCardPreviewCardProps } from "../hooks/usePokemonCardCreator.js";

const hiddenInputStyle = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: 0,
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
} as const satisfies React.CSSProperties;

export default function PokemonCardPreviewCard({
  fileInputRef,
  hasContent,
  imageFilename,
  imageSrc,
  inputAccept,
  isRendering,
  onImageInputChange,
  onDragLeave,
  onDragOver,
  onDrop,
  onOpenImagePicker,
  onRemoveImage,
  previewCanvasRef,
}: PokemonCardPreviewCardProps) {
  // NOTE (behavior freeze): `isDragging` is forwarded by the hook but was never
  // consumed by this component's markup, so it is intentionally not destructured.
  return (
    <div
      className="rounded-xl border overflow-hidden relative"
      style={{
        borderColor: "var(--border-color)",
        boxShadow: "var(--card-shadow)",
        backgroundColor: "var(--card-bg)",
      }}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={inputAccept}
        style={hiddenInputStyle}
        onChange={onImageInputChange}
      />
      <CreatorPreviewHeader
        fileLabel={imageSrc ? imageFilename : "pokemon-card-preview"}
        hasReplace={Boolean(imageSrc)}
        onOpenPicker={onOpenImagePicker}
        onRemove={onRemoveImage}
      />
      {hasContent ? (
        <div
          className="p-4 flex justify-center"
          style={{ backgroundColor: "var(--bg-tertiary)" }}
        >
          <div className="relative w-full max-w-full">
            <canvas
              ref={previewCanvasRef}
              className="w-full h-auto block max-h-[720px] object-contain"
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
            Fill in all fields to see preview
          </p>
        </button>
      )}
    </div>
  );
}
