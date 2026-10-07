import { Upload, X } from "lucide-react";
import { useState } from "react";
import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { formatSize } from "../lib/resizeMath.js";
import { bytesLabel } from "../../../shared/lib/fileValidation.js";
import type {
  ResizerQueueCardProps,
  ResizePlannedRow,
} from "../hooks/useImageResizer.js";
import ResizerEmptyState from "./ResizerEmptyState.tsx";

/**
 * EX-02's intake is a list, not a preview: nothing is rendered before or after,
 * because the one thing a batch has to say per file is what its own numbers
 * became. `reports/104` records that refusal — a per-file preview would cost a
 * decode plus a canvas per row on top of the queue's own work, and the row
 * already names both sizes.
 */
function rowMeta(row: ResizePlannedRow): string {
  if (row.status === "reading") return `${bytesLabel(row.bytes)} · reading size`;
  if (row.status === "unreadable") return `${bytesLabel(row.bytes)} · size unread`;
  if (!row.source) return `${bytesLabel(row.bytes)} · size unread`;
  if (!row.target) return `${bytesLabel(row.bytes)} · ${formatSize(row.source)}`;
  return `${bytesLabel(row.bytes)} · ${formatSize(row.source)} → ${formatSize(row.target)}`;
}

export default function ResizerQueueCard({
  exportableCount,
  fileInputRef,
  hasFiles,
  inputAccept,
  isRunning,
  onAddFiles,
  onClearAll,
  onOpenPicker,
  onRemoveRow,
  onRowsChange,
  refusedCount,
  rows,
  targetSummary,
  unreadableCount,
}: ResizerQueueCardProps) {
  const [isDragging, setIsDragging] = useState(false);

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
        ref={fileInputRef}
        type="file"
        multiple
        accept={inputAccept}
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onRowsChange}
      />

      {!hasFiles ? (
        <ResizerEmptyState
          isDragging={isDragging}
          onDragLeave={() => setIsDragging(false)}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            void onAddFiles(event.dataTransfer.files);
          }}
          onOpenPicker={onOpenPicker}
        />
      ) : (
        <>
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 border-b max-sm:flex-col max-sm:items-stretch"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--bg-tertiary)",
            }}
          >
            <div className="min-w-0">
              <p
                className="text-sm font-medium m-0"
                style={{ color: "var(--text-secondary)" }}
              >
                {`Files (${exportableCount})`}
              </p>
              <p
                className="text-xs mt-1 mb-0"
                style={{ color: "var(--text-tertiary)" }}
              >
                {`${targetSummary} · one ZIP`}
              </p>
              {refusedCount + unreadableCount > 0 ? (
                <p
                  className="text-xs mt-1 mb-0"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {[
                    refusedCount
                      ? `${refusedCount} ${refusedCount === 1 ? "file is" : "files are"} over the limit and will be skipped`
                      : null,
                    unreadableCount
                      ? `${unreadableCount} ${unreadableCount === 1 ? "file" : "files"} could not be read`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenPicker}
                disabled={isRunning}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer border disabled:cursor-not-allowed"
                style={{
                  borderColor: "var(--border-color)",
                  backgroundColor: "var(--card-bg)",
                  color: "var(--text-secondary)",
                }}
              >
                <Upload size={14} />
                Add files
              </button>
              <button
                type="button"
                onClick={onClearAll}
                disabled={isRunning}
                className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer border disabled:cursor-not-allowed"
                style={{
                  borderColor: "var(--border-color)",
                  backgroundColor: "var(--card-bg)",
                  color: "var(--text-secondary)",
                }}
              >
                Clear
              </button>
            </div>
          </div>

          <div className="p-3 space-y-2 max-h-[680px] overflow-y-auto">
            {rows.map((row) => (
              <div
                key={row.id}
                className="flex items-start gap-3 p-3 rounded-lg"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  border: "1px solid var(--border-color)",
                }}
              >
                <div className="flex-1 min-w-0">
                  <p
                    className="text-sm truncate m-0"
                    title={row.name}
                    style={{ color: "var(--text-primary)" }}
                  >
                    {row.name}
                  </p>
                  <p
                    className="text-xs m-0 mt-1"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {rowMeta(row)}
                  </p>
                  {row.target?.refusal ? (
                    <p
                      className="text-xs m-0 mt-1"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {`Skipped: ${row.target.refusal}`}
                    </p>
                  ) : null}
                  {row.target && !row.target.refusal && row.target.distorted ? (
                    <p
                      className="text-xs m-0 mt-1"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      This shape will be stretched.
                    </p>
                  ) : null}
                  {row.note ? (
                    <p
                      className="text-xs m-0 mt-1"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {row.note}
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveRow(row.id)}
                  disabled={isRunning}
                  aria-label={`Remove ${row.name}`}
                  className="p-1.5 rounded-md cursor-pointer border-none shrink-0 disabled:cursor-not-allowed"
                  style={{
                    color: "var(--text-tertiary)",
                    backgroundColor: "transparent",
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
