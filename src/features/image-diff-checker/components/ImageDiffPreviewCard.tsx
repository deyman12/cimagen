import { useEffect, useRef } from "react";
import { ImageIcon, Loader2, X } from "lucide-react";
import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";
import type { ImageDiffPreviewCardProps } from "../hooks/useImageDiffChecker.js";

interface IntakeZoneProps {
  label: string;
  fileName: string;
  src: string | null;
  onDropFile: (file: File | null | undefined) => void;
  onOpenPicker: () => void;
  onRemove: () => void;
}

function IntakeZone({
  label,
  fileName,
  src,
  onDropFile,
  onOpenPicker,
  onRemove,
}: IntakeZoneProps) {
  return (
    <div
      className="rounded-lg border p-3 space-y-3"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        onDropFile(event.dataTransfer.files?.[0]);
      }}
    >
      <span
        className="block text-sm font-medium"
        style={{ color: "var(--text-secondary)" }}
      >
        {label}
      </span>
      {src ? (
        <>
          <img
            src={src}
            alt={`${label}: ${fileName}`}
            className="w-full h-auto block max-h-[220px] object-contain rounded-md"
          />
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-xs truncate"
              style={{ color: "var(--text-tertiary)" }}
            >
              {fileName}
            </span>
            <button
              type="button"
              onClick={onRemove}
              aria-label={`Remove the ${label.toLowerCase()}`}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium cursor-pointer border transition-all"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                color: "var(--text-secondary)",
                borderColor: "var(--border-color)",
              }}
            >
              <X size={13} />
              Remove
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={onOpenPicker}
          className="w-full flex flex-col items-center justify-center py-10 border-none cursor-pointer rounded-md"
          style={{ backgroundColor: "var(--bg-tertiary)", color: "inherit" }}
        >
          <ImageIcon
            size={32}
            style={{ color: "var(--text-tertiary)" }}
            className="mb-2 opacity-40"
          />
          <p className="text-sm m-0" style={{ color: "var(--text-tertiary)" }}>
            {`Upload the ${label.toLowerCase()}, or drop it here`}
          </p>
        </button>
      )}
    </div>
  );
}

export default function ImageDiffPreviewCard({
  afterFileInputRef,
  afterName,
  afterSrc,
  beforeFileInputRef,
  beforeName,
  beforeSrc,
  comparedSize,
  diffImageData,
  hasAfter,
  hasBefore,
  inputAccept,
  isComparing,
  onAfterDrop,
  onAfterInputChange,
  onBeforeDrop,
  onBeforeInputChange,
  onOpenAfterPicker,
  onOpenBeforePicker,
  onRemoveAfter,
  onRemoveBefore,
  stats,
}: ImageDiffPreviewCardProps) {
  useAnnounceStatus(isComparing, "Processing...");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasBoth = hasBefore && hasAfter;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !diffImageData) return;
    canvas.width = diffImageData.width;
    canvas.height = diffImageData.height;
    const context = canvas.getContext("2d");
    if (context) context.putImageData(diffImageData, 0, 0);
  }, [diffImageData]);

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
        ref={beforeFileInputRef}
        type="file"
        accept={inputAccept}
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onBeforeInputChange}
      />
      <input
        ref={afterFileInputRef}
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
          {hasBoth
            ? `${beforeName} vs ${afterName}`
            : "image-diff-checker"}
        </span>
        {isComparing && (
          <Loader2
            size={16}
            className="animate-spin"
            style={{ color: "var(--text-tertiary)" }}
          />
        )}
      </div>

      <div
        className="p-4 space-y-4"
        style={{ backgroundColor: "var(--bg-tertiary)" }}
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <IntakeZone
            label="Before image"
            fileName={beforeName}
            src={beforeSrc}
            onDropFile={onBeforeDrop}
            onOpenPicker={onOpenBeforePicker}
            onRemove={onRemoveBefore}
          />
          <IntakeZone
            label="After image"
            fileName={afterName}
            src={afterSrc}
            onDropFile={onAfterDrop}
            onOpenPicker={onOpenAfterPicker}
            onRemove={onRemoveAfter}
          />
        </div>

        {hasBoth && diffImageData && stats && (
          <div
            className="rounded-lg border p-3 space-y-3"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--card-bg)",
            }}
          >
            <canvas
              ref={canvasRef}
              role="img"
              aria-label="Difference visualization: changed pixels highlighted over the dimmed before image"
              className="w-full h-auto block rounded-md"
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ["Changed pixels", stats.changedPixels.toLocaleString()],
                ["Changed share", `${stats.changedPercent.toFixed(2)}%`],
                [
                  "Mean difference",
                  stats.meanAbsoluteDifference.toFixed(2),
                ],
                [
                  "Changed region",
                  stats.boundingBox
                    ? `${stats.boundingBox.width} × ${stats.boundingBox.height} at ${stats.boundingBox.x}, ${stats.boundingBox.y}`
                    : "None",
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <p
                    className="text-xs m-0 mb-1"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {label}
                  </p>
                  <p
                    className="text-sm font-semibold m-0"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {value}
                  </p>
                </div>
              ))}
            </div>
            {comparedSize && (
              <p
                className="text-xs m-0"
                style={{ color: "var(--text-tertiary)" }}
              >
                {`Compared at ${comparedSize.width} × ${comparedSize.height} pixels.`}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
