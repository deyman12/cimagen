import MemeCanvas from "./MemeCanvas.tsx";
import MemeEmptyState from "./MemeEmptyState.tsx";
import type { MemePreviewSectionProps } from "../hooks/useMemeEditor.js";

export default function MemePreviewSection({
  hasTemplate,
  previewFrameRef,
  previewCanvasRef,
  rendered,
  selectedBound,
  selectedPreview,
  selectionVisible,
  selectedLayerLocked,
  isRendering,
  onSelectionTransform,
  onPreviewPointerDown,
}: MemePreviewSectionProps) {
  return (
    <div
      className="rounded-xl border p-3"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <div ref={previewFrameRef} className="w-full">
        {hasTemplate ? (
          <MemeCanvas
            previewCanvasRef={previewCanvasRef}
            rendered={rendered}
            selectedBound={selectedBound}
            selectedPreview={selectedPreview}
            selectionVisible={selectionVisible}
            selectedLayerLocked={selectedLayerLocked}
            isRendering={isRendering}
            onSelectionTransform={onSelectionTransform}
            onPreviewPointerDown={onPreviewPointerDown}
          />
        ) : (
          <MemeEmptyState />
        )}
      </div>
    </div>
  );
}
