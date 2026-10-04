import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { Loader2 } from "lucide-react";
import CreatorPreviewHeader from "../../../shared/ui/CreatorPreviewHeader.tsx";
import OcrImagePreviewPane from "./OcrImagePreviewPane.tsx";
import OcrTextEditorPane from "./OcrTextEditorPane.tsx";
import type { OcrResultCardProps } from "../hooks/useOcrReader.js";

function ResultStatus({
  isProcessing,
}: {
  isProcessing: boolean;
}) {
  return (
    <span
      className="hidden sm:inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs font-medium"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        color: "var(--text-secondary)",
      }}
    >
      {isProcessing ? <Loader2 size={12} className="animate-spin" /> : null}
      {/* The number itself lives in the one progress surface (IN-05); this chip
          is a state label, and it is hidden below `sm`, so it was never the
          place a phone user could read progress from. */}
      {isProcessing ? "Processing" : "Editable result"}
    </span>
  );
}

export default function OcrResultCard({
  fileInputRef,
  hasImage,
  imageFilename,
  imageSrc,
  inputAccept,
  isDragging,
  isProcessing,
  ocrText,
  onDragLeave,
  onDragOver,
  onDrop,
  onImageInputChange,
  onOpenImagePicker,
  onRemoveImage,
  onTextChange,
  progress,
  statusText,
  wordCount,
}: OcrResultCardProps) {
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
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onImageInputChange}
      />

      <CreatorPreviewHeader
        fileLabel={hasImage ? imageFilename : undefined}
        hasReplace={hasImage}
        onOpenPicker={onOpenImagePicker}
        onRemove={onRemoveImage}
        right={<ResultStatus isProcessing={isProcessing} />}
        title="Result"
      />

      <div className="p-4" style={{ backgroundColor: "var(--bg-tertiary)" }}>
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] gap-4 items-stretch">
          <OcrImagePreviewPane
            hasImage={hasImage}
            imageFilename={imageFilename}
            imageSrc={imageSrc}
            isDragging={isDragging}
            onDragLeave={onDragLeave}
            onDragOver={onDragOver}
            onDrop={onDrop}
            onOpenImagePicker={onOpenImagePicker}
          />

          <OcrTextEditorPane
            hasImage={hasImage}
            isProcessing={isProcessing}
            ocrText={ocrText}
            onTextChange={onTextChange}
            progress={progress}
            statusText={statusText}
            wordCount={wordCount}
          />
        </div>
      </div>
    </div>
  );
}
