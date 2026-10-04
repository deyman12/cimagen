import type { RefObject } from "react";
import { Loader2, Upload } from "lucide-react";
import CreatorUploadDropzone from "../../../shared/ui/CreatorUploadDropzone.tsx";
import WatermarkSelectionOverlay from "../../../shared/ui/WatermarkSelectionOverlay.tsx";
import type {
  WatermarkBackgroundPointerEvent,
  WatermarkSelectionGuides,
  WatermarkTransformEvent,
} from "../../../shared/ui/watermarkOverlayTypes.js";
import type {
  WatermarkBound,
  WatermarkRenderResult,
} from "../lib/index.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";
import { uploadFormatsHint } from "../../../shared/lib/fileValidation.js";

export type WatermarkPreviewAreaProps = {
  containerRef: RefObject<HTMLDivElement | null>;
  imageSrc: string | null;
  isDragging: boolean;
  onDraggingChange: (dragging: boolean) => void;
  onOpenImagePicker: () => void;
  onDropFiles: (files: File[]) => void;
  baseCanvasRef: RefObject<HTMLCanvasElement | null>;
  watermarkCanvasRef: RefObject<HTMLCanvasElement | null>;
  rendered: WatermarkRenderResult | null;
  selectedBound: WatermarkBound | null;
  guides: WatermarkSelectionGuides;
  selectionVisible: boolean;
  showGrid: boolean;
  isRendering: boolean;
  selectedLayerLocked: boolean | undefined;
  onTransform: (event: WatermarkTransformEvent) => void;
  onBackgroundPointerDown: (event: WatermarkBackgroundPointerEvent) => void;
};

/** Preview card: upload dropzone before an image, canvas stack + selection overlay after. */
export default function WatermarkPreviewArea({
  containerRef,
  imageSrc,
  isDragging,
  onDraggingChange,
  onOpenImagePicker,
  onDropFiles,
  baseCanvasRef,
  watermarkCanvasRef,
  rendered,
  selectedBound,
  guides,
  selectionVisible,
  showGrid,
  isRendering,
  selectedLayerLocked,
  onTransform,
  onBackgroundPointerDown,
}: WatermarkPreviewAreaProps) {
  useAnnounceStatus(isRendering, "Processing...");
  return (
    <div
      ref={containerRef}
      className="rounded-xl border p-3"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      {!imageSrc ? (
        <CreatorUploadDropzone
          isDragging={isDragging}
          desktopMinHeightClass="sm:min-h-[520px]"
          dragIcon={Upload}
          idleIcon={Upload}
          onOpenImagePicker={onOpenImagePicker}
          onDrop={(event) => {
            event.preventDefault();
            onDraggingChange(false);
            onDropFiles(Array.from(event.dataTransfer.files || []));
          }}
          onDragOver={(event) => {
            event.preventDefault();
            onDraggingChange(true);
          }}
          onDragLeave={() => onDraggingChange(false)}
          title="Upload one or many base images to start editing"
          description={`${uploadFormatsHint()}. Multiple images enable batch workflow.`}
        />
      ) : (
        <div className="relative max-w-full flex justify-center">
          <div className="relative inline-block mx-auto">
            <canvas
              ref={baseCanvasRef}
              className="block absolute inset-0 w-full h-full"
            />
            <canvas
              ref={watermarkCanvasRef}
              className="block relative max-w-full h-auto"
            />
            <WatermarkSelectionOverlay
              width={rendered?.baseLayer.width || 0}
              height={rendered?.baseLayer.height || 0}
              selectedBound={selectedBound}
              selectedPreview={rendered?.selectedLayerCanvas || null}
              guides={guides}
              visible={selectionVisible && !selectedLayerLocked}
              showGrid={showGrid}
              onTransform={onTransform}
              onBackgroundMouseDown={onBackgroundPointerDown}
            />
          </div>
          {isRendering && (
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{ backgroundColor: "rgba(15,23,42,0.16)" }}
            >
              <Loader2
                size={24}
                className="animate-spin"
                style={{ color: "#fff" }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
