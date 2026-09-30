import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { Loader2 } from "lucide-react";
import type { PdfPreviewCardProps } from "../hooks/usePdfConverter.js";
import PdfPageQueue from "./PdfPageQueue.tsx";
import PdfPreviewPane from "./PdfPreviewPane.tsx";
import PdfResultToolbar from "./PdfResultToolbar.tsx";
import PdfUploadEmptyState from "./PdfUploadEmptyState.tsx";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function PdfPreviewCard({
  draggedIndex,
  fileInputRef,
  hasImages,
  images,
  inputAccept,
  isDragging,
  isProcessing,
  onAddImages,
  onClearAll,
  onDragEnd,
  onDragEnterPage,
  onDragLeave,
  onDragOver,
  onDrop,
  onFilesInputChange,
  onRemoveImage,
  onRotateImage,
  onStartDragPage,
  previewUrls,
  queueCount,
}: PdfPreviewCardProps) {
  useAnnounceStatus(isProcessing, "Processing...");
  return (
    <div
      className="rounded-xl border overflow-hidden"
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
        multiple
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onFilesInputChange}
      />

      {hasImages ? (
        <>
          <PdfResultToolbar
            count={queueCount}
            isProcessing={isProcessing}
            onAddImages={onAddImages}
            onClearAll={onClearAll}
          />

          <div
            className="p-4"
            style={{ backgroundColor: "var(--bg-tertiary)" }}
          >
            <div className="grid grid-cols-1 xl:grid-cols-[320px_minmax(0,1fr)] gap-4 items-start">
              <PdfPageQueue
                draggedIndex={draggedIndex}
                images={images}
                onDragEnd={onDragEnd}
                onDragEnterPage={onDragEnterPage}
                onRemoveImage={onRemoveImage}
                onRotateImage={onRotateImage}
                onStartDragPage={onStartDragPage}
              />

              <div className="relative">
                <PdfPreviewPane previewUrls={previewUrls} />

                {isProcessing ? (
                  <div
                    className="absolute inset-0 flex items-center justify-center rounded-lg"
                    style={{ backgroundColor: "rgba(15, 23, 42, 0.18)" }}
                  >
                    <Loader2
                      size={24}
                      className="animate-spin"
                      style={{ color: "#fff" }}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </>
      ) : (
        <PdfUploadEmptyState
          isDragging={isDragging}
          onDragLeave={onDragLeave}
          onDragOver={onDragOver}
          onDrop={onDrop}
          onOpenImagePicker={onAddImages}
        />
      )}
    </div>
  );
}
