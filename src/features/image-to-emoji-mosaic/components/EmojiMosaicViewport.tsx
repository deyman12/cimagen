import EmojiEmptyState from "./EmojiEmptyState.tsx";
import type { EmojiMosaicResult } from "../lib/index.js";

export default function EmojiMosaicViewport({
  background,
  imageSrc,
  isDragging,
  mosaic,
  onDrop,
  onOpenImagePicker,
  onDragOver,
  onDragLeave,
  previewCanvas,
  previewMode,
  transparentCheckerboard,
}: {
  background: string;
  imageSrc: string | null;
  isDragging: boolean;
  mosaic: EmojiMosaicResult | null;
  onDrop: (event: React.DragEvent<HTMLDivElement>) => void;
  onOpenImagePicker: () => void;
  onDragOver: (event: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave: (event: React.DragEvent<HTMLDivElement>) => void;
  previewCanvas: HTMLCanvasElement | null;
  previewMode: string;
  transparentCheckerboard: React.CSSProperties;
}) {
  if (!imageSrc) {
    return (
      <EmojiEmptyState
        isDragging={isDragging}
        onDrop={onDrop}
        onOpenImagePicker={onOpenImagePicker}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
      />
    );
  }

  if (previewMode === "original") {
    return (
      <div className="flex items-center justify-center min-h-[520px] p-6">
        <img
          src={imageSrc}
          alt="Original reference"
          className="block max-w-full max-h-[520px] object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className="relative max-h-[620px] overflow-auto px-5 py-5 flex justify-center"
      style={
        background === "transparent"
          ? transparentCheckerboard
          : { backgroundColor: background }
      }
    >
      {previewCanvas ? (
        <canvas
          width={previewCanvas.width}
          height={previewCanvas.height}
          ref={(node) => {
            if (!node) return;
            // 2D context assumed present; original drew without a null check
            // (it would throw on null), so `!` freezes that behavior.
            const context = node.getContext("2d")!;
            context.clearRect(0, 0, node.width, node.height);
            context.drawImage(previewCanvas, 0, 0);
          }}
          className="block max-w-full h-auto"
          style={{ imageRendering: "auto" }}
        />
      ) : (
        <div className="text-sm" style={{ color: "var(--text-tertiary)" }}>
          Generating emoji mosaic...
        </div>
      )}
      {background === "transparent" && mosaic && (
        <div
          className="absolute bottom-3 right-3 px-2 py-1 rounded-md text-[11px] font-medium"
          style={{ backgroundColor: "rgba(15,23,42,0.72)", color: "#ffffff" }}
        >
          Transparent background visible on checkerboard
        </div>
      )}
    </div>
  );
}
