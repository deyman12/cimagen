import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { Download, ImageIcon, Loader2 } from "lucide-react";
import CreatorPreviewHeader from "../../../shared/ui/CreatorPreviewHeader.tsx";
import type { SplitterPreviewCardProps } from "../hooks/useImageSplitter.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function SplitterPreviewCard({
  fileInputRef,
  hasImage,
  imageFilename,
  inputAccept,
  isRendering,
  onDownloadTile,
  onDragLeave,
  onDragOver,
  onDrop,
  onImageInputChange,
  onOpenImagePicker,
  onRemoveImage,
  previewCanvasRef,
  tileViews,
  presetCols,
}: SplitterPreviewCardProps) {
  useAnnounceStatus(isRendering, "Processing...");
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
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onImageInputChange}
      />

      <CreatorPreviewHeader
        fileLabel={hasImage ? imageFilename : "splitter-preview"}
        hasReplace={hasImage}
        onOpenPicker={onOpenImagePicker}
        onRemove={onRemoveImage}
      />

      {hasImage ? (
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
          {tileViews.length > 0 && (
            <div className="p-4 space-y-3">
              <p
                className="text-sm font-medium m-0"
                style={{ color: "var(--text-secondary)" }}
              >
                Tiles — download individually, or all at once from the export
                card
              </p>
              <div
                className="grid gap-3"
                style={{
                  gridTemplateColumns: `repeat(${presetCols}, minmax(0, 1fr))`,
                }}
              >
                {tileViews.map(({ tile, previewUrl }) => (
                  <div key={tile.index} className="space-y-1.5">
                    <img
                      src={previewUrl}
                      alt={`Tile ${tile.index + 1}`}
                      className="w-full h-auto block rounded-md border"
                      style={{ borderColor: "var(--border-color)" }}
                    />
                    <button
                      type="button"
                      onClick={() => void onDownloadTile(tile)}
                      className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium cursor-pointer border transition-all"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        color: "var(--text-secondary)",
                        borderColor: "var(--border-color)",
                      }}
                    >
                      <Download size={13} />
                      {`Tile ${tile.index + 1}`}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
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
            Upload an image to split it into tiles
          </p>
        </button>
      )}
    </div>
  );
}
