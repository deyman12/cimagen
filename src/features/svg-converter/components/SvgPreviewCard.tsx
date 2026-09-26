import { Loader2, Palette } from "lucide-react";
import CreatorPreviewHeader from "../../../shared/ui/CreatorPreviewHeader.tsx";
import type { SvgPreviewCardProps as PreviewCardBase } from "../hooks/useSvgConverter.js";

// The original JSX destructured isProcessing even though the hook never
// forwarded it (frozen dead-spinner bug, see useSvgConverter note).
type SvgPreviewCardProps = PreviewCardBase & { isProcessing?: boolean };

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

export default function SvgPreviewCard({
  fileInputRef,
  hasImage,
  imageFilename,
  inputAccept,
  isProcessing,
  svgOutput,
  onImageInputChange,
  onDragLeave,
  onDragOver,
  onDrop,
  onOpenImagePicker,
  onRemoveImage,
}: SvgPreviewCardProps) {
  return (
    <div
      className="rounded-xl border overflow-hidden"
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
        fileLabel={hasImage ? imageFilename : "svg-preview"}
        hasReplace={hasImage}
        onOpenPicker={onOpenImagePicker}
        onRemove={onRemoveImage}
      />

      {svgOutput ? (
        <div className="p-8" style={{ backgroundColor: "var(--bg-tertiary)" }}>
          {/* SEC-005: render the generated SVG through an <img> so it is an
              inert image resource (scripts/handlers cannot execute), instead
              of injecting markup into the page. */}
          <img
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgOutput)}`}
            alt="Generated SVG preview"
            style={{ maxWidth: "100%", height: "auto", display: "block" }}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpenImagePicker}
          className="w-full flex flex-col items-center justify-center py-24 border-none cursor-pointer"
          style={{ backgroundColor: "var(--bg-tertiary)", color: "inherit" }}
        >
          {hasImage && isProcessing ? (
            <>
              <Loader2
                size={24}
                className="animate-spin mb-3"
                style={{ color: "var(--text-tertiary)" }}
              />
              <p
                className="text-sm m-0"
                style={{ color: "var(--text-tertiary)" }}
              >
                Converting to SVG...
              </p>
            </>
          ) : (
            <>
              <Palette
                size={48}
                style={{ color: "var(--text-tertiary)" }}
                className="mb-3 opacity-40"
              />
              <p
                className="text-sm m-0"
                style={{ color: "var(--text-tertiary)" }}
              >
                Upload an image to see preview
              </p>
            </>
          )}
        </button>
      )}
    </div>
  );
}
