import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { ImageIcon, Loader2, X } from "lucide-react";
import type { BeforeAfterPreviewCardProps } from "../hooks/useBeforeAfterCombiner.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

interface IntakeView {
  src: string | null;
  fileName: string;
}

function IntakeZone({
  intake,
  label,
  onDropFile,
  onOpenPicker,
  onRemove,
}: {
  intake: IntakeView;
  label: string;
  onDropFile: (file: File | null | undefined) => void;
  onOpenPicker: () => void;
  onRemove: () => void;
}) {
  return (
    <div
      className="relative rounded-lg border overflow-hidden"
      style={{ borderColor: "var(--border-color)" }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        onDropFile(event.dataTransfer.files?.[0]);
      }}
    >
      <div
        className="flex items-center justify-between px-3 py-2 border-b"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="text-xs font-medium truncate"
          style={{ color: "var(--text-secondary)" }}
        >
          {intake.src ? intake.fileName || label : label}
        </span>
        {intake.src && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${label.toLowerCase()} image`}
            className="flex items-center justify-center w-6 h-6 rounded-md cursor-pointer border transition-all"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-secondary)",
              borderColor: "var(--border-color)",
            }}
          >
            <X size={12} />
          </button>
        )}
      </div>
      {intake.src ? (
        <img
          src={intake.src}
          alt={`${label} image`}
          className="w-full h-36 object-cover block"
        />
      ) : (
        <button
          type="button"
          onClick={onOpenPicker}
          className="w-full flex flex-col items-center justify-center h-36 border-none cursor-pointer"
          style={{ backgroundColor: "var(--bg-tertiary)", color: "inherit" }}
        >
          <ImageIcon
            size={32}
            style={{ color: "var(--text-tertiary)" }}
            className="mb-2 opacity-40"
          />
          <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
            {`Upload the ${label.toLowerCase()} image`}
          </p>
        </button>
      )}
    </div>
  );
}

export default function BeforeAfterPreviewCard({
  after,
  afterInputRef,
  before,
  beforeInputRef,
  hasPair,
  inputAccept,
  isRendering,
  onAfterDrop,
  onAfterInputChange,
  onBeforeDrop,
  onBeforeInputChange,
  onOpenAfterPicker,
  onOpenBeforePicker,
  onRemoveAfter,
  onRemoveBefore,
  previewCanvasRef,
}: BeforeAfterPreviewCardProps) {
  useAnnounceStatus(isRendering, "Processing...");
  return (
    <div
      className="rounded-xl border overflow-hidden relative"
      style={{
        borderColor: "var(--border-color)",
        boxShadow: "var(--card-shadow)",
        backgroundColor: "var(--card-bg)",
      }}
    >
      <input
        ref={beforeInputRef}
        type="file"
        accept={inputAccept}
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onBeforeInputChange}
      />
      <input
        ref={afterInputRef}
        type="file"
        accept={inputAccept}
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onAfterInputChange}
      />

      <div
        className="flex items-center justify-between px-4 py-3 border-b"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasPair ? "Combined preview" : "before-after-preview"}
        </span>
      </div>

      <div className="p-4 grid grid-cols-2 gap-3">
        <IntakeZone
          intake={before}
          label="Before"
          onDropFile={onBeforeDrop}
          onOpenPicker={onOpenBeforePicker}
          onRemove={onRemoveBefore}
        />
        <IntakeZone
          intake={after}
          label="After"
          onDropFile={onAfterDrop}
          onOpenPicker={onOpenAfterPicker}
          onRemove={onRemoveAfter}
        />
      </div>

      {hasPair && (
        <div
          className="px-4 pb-4 flex justify-center"
          style={{ backgroundColor: "var(--card-bg)" }}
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
      )}
    </div>
  );
}
