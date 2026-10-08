import { useState } from "react";
import { ImageIcon, Loader2, Plus, ScanFace } from "lucide-react";
import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import type { FaceBlurPreviewCardProps } from "../hooks/useFaceBlur.js";
import BeforeAfterComparisonSlider from "./BeforeAfterComparisonSlider.tsx";
import EditableRegionOverlay from "./EditableRegionOverlay.tsx";
import FaceBlurActions from "./FaceBlurActions.tsx";
import FaceBlurEmptyState from "./FaceBlurEmptyState.tsx";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function FaceBlurPreviewCard({
  comparisonSlider,
  faces,
  manualRegions,
  hasImage,
  imageFilename,
  imageInputRef,
  inputAccept,
  isBusy,
  originalCanvasRef,
  processedCanvasRef,
  showBoxes,
  onAddManualRegion,
  onEditRegionGeometry,
  onFileSelect,
  onImageInputChange,
  onOpenImagePicker,
  onRemoveImage,
  onRemoveManualRegion,
  onToggleFace,
}: FaceBlurPreviewCardProps) {
  useAnnounceStatus(isBusy, "Processing...");
  const [isDragging, setIsDragging] = useState(false);
  const [targetedRegionId, setTargetedRegionId] = useState<string | null>(null);

  // The boxes are positioned in % of this container; a drag divides its pixel
  // delta by the same rect to land back in normalized space.
  const getBounds = (): DOMRect | null =>
    comparisonSlider.containerRef.current?.getBoundingClientRect() ?? null;

  return (
    <div
      className="rounded-xl border overflow-hidden"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <input
        ref={imageInputRef}
        type="file"
        accept={inputAccept}
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onImageInputChange}
      />

      {!hasImage ? (
        <FaceBlurEmptyState
          isDragging={isDragging}
          onOpenImagePicker={onOpenImagePicker}
          onDragLeave={() => setIsDragging(false)}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            void onFileSelect(event.dataTransfer.files?.[0] || null);
          }}
        />
      ) : (
        <>
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 border-b"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--bg-tertiary)",
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <ImageIcon size={14} style={{ color: "var(--text-tertiary)" }} />
              <span
                className="text-sm truncate"
                style={{ color: "var(--text-secondary)" }}
              >
                {imageFilename}
              </span>
            </div>
            <FaceBlurActions
              onOpenImagePicker={onOpenImagePicker}
              onRemoveImage={onRemoveImage}
            />
          </div>

          <div
            className="p-4"
            style={{ backgroundColor: "var(--bg-tertiary)" }}
          >
            <div
              ref={comparisonSlider.containerRef}
              className="relative block w-fit max-w-full mx-auto select-none"
              style={{ touchAction: "none" }}
              {...comparisonSlider.sliderHandlers}
            >
              <canvas
                ref={originalCanvasRef}
                className="block relative max-w-full h-auto"
                style={{
                  clipPath: `inset(0 ${100 - comparisonSlider.position}% 0 0)`,
                }}
              />

              <div
                className="absolute inset-0 overflow-hidden"
                style={{
                  clipPath: `inset(0 0 0 ${comparisonSlider.position}%)`,
                }}
              >
                <canvas
                  ref={processedCanvasRef}
                  className="block max-w-full h-auto"
                />
              </div>

              <div className="absolute top-3 left-3 px-2 py-1 rounded-md text-xs font-medium bg-white/90 text-slate-800">
                Before
              </div>
              <div className="absolute top-3 right-3 px-2 py-1 rounded-md text-xs font-medium bg-slate-900/80 text-white">
                After
              </div>

              {showBoxes &&
                faces.map((face, index) => (
                  <EditableRegionOverlay
                    key={face.id}
                    id={face.id}
                    kind="detected"
                    x={face.x}
                    y={face.y}
                    width={face.width}
                    height={face.height}
                    active={Boolean(face.active)}
                    label={String(index + 1)}
                    focused={targetedRegionId === face.id}
                    getBounds={getBounds}
                    onFocusChange={setTargetedRegionId}
                    onEdit={(rect) => onEditRegionGeometry(face.id, rect)}
                    onToggle={() => onToggleFace(face.id)}
                  />
                ))}

              {showBoxes &&
                manualRegions.map((region, index) => (
                  <EditableRegionOverlay
                    key={region.id}
                    id={region.id}
                    kind="manual"
                    x={region.x}
                    y={region.y}
                    width={region.width}
                    height={region.height}
                    active
                    label={`M${index + 1}`}
                    focused={targetedRegionId === region.id}
                    getBounds={getBounds}
                    onFocusChange={setTargetedRegionId}
                    onEdit={(rect) => onEditRegionGeometry(region.id, rect)}
                    onRemove={() => onRemoveManualRegion(region.id)}
                  />
                ))}

              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-xs font-medium bg-slate-900/78 text-white flex items-center gap-2 whitespace-nowrap">
                <ScanFace size={12} />
                Drag a box to move it, its corner to resize; click a face to toggle blur
              </div>

              <BeforeAfterComparisonSlider
                position={comparisonSlider.position}
              />

              <button
                type="button"
                onClick={onAddManualRegion}
                onPointerDown={(event) => event.stopPropagation()}
                className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer border shadow-sm"
                style={{
                  backgroundColor: "rgba(168, 85, 247, 0.12)",
                  borderColor: "rgba(168, 85, 247, 0.4)",
                  color: "#7e22ce",
                  zIndex: 4,
                }}
              >
                <Plus size={14} />
                Add blur area
              </button>

              {isBusy && (
                <div
                  className="absolute inset-0 flex items-center justify-center"
                  style={{ backgroundColor: "rgba(15,23,42,0.16)" }}
                >
                  <Loader2
                    size={24}
                    className="animate-spin"
                    style={{ color: "#0f172a" }}
                  />
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
