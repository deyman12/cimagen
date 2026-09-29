import { useState } from "react";
import { History, Trash2, RotateCcw, X, Clock } from "lucide-react";
import type { HistoryEntry } from "../hooks/historyTypes.js";

// NOTE: the eight legacy call sites pass feature-owned, heterogeneous `state`
// payloads (text / topText / filter / imageFilename / card settings…). The
// panel only ever reads the four optional string labels below, via one
// localized cast at render — the fallback chain mirrors the legacy
// `entry.state?.x ||` reads exactly.
// `HistoryEntry<never>` encodes "the panel hands back the very entry it got
// from `history`": under contravariant parameter checks, `state: never` is
// assignable to every call site's narrower state type, so all frozen typed
// handlers keep compiling without weakening any payload to `any`.
type PanelStateLabels = Partial<
  Record<"text" | "topText" | "imageFilename" | "filter", string>
>;

type HistoryPanelProps = {
  history?: HistoryEntry[] | null;
  onRestore: (entry: HistoryEntry<never>) => void;
  onDelete: (entryId: string) => void;
  onClear: () => void;
  /** Set when the list exists in memory but could not be persisted (B8-1). */
  storageWarning?: string | null;
};

function formatTime(timestamp: number): string {
  const d = new Date(timestamp);
  const now = new Date();
  // `getTime()` pair is the exact numeric result of the legacy `now - d`.
  const diff = now.getTime() - d.getTime();

  if (diff < 60000) return "just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;

  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function HistoryPanel({
  history,
  onRestore,
  onDelete,
  onClear,
  storageWarning,
}: HistoryPanelProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (!history || history.length === 0) {
    return (
      <button
        disabled
        className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm border transition-colors cursor-not-allowed opacity-40"
        style={{
          borderColor: "var(--border-color)",
          color: "var(--text-tertiary)",
          backgroundColor: "transparent",
        }}
      >
        <History size={16} />
        History
      </button>
    );
  }

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm border transition-colors cursor-pointer"
        style={{
          borderColor: "var(--border-color)",
          color: "var(--text-secondary)",
          backgroundColor: isOpen ? "var(--bg-tertiary)" : "transparent",
        }}
      >
        <History size={16} />
        History
        <span
          className="ml-1 px-1.5 py-0.5 rounded-full text-xs font-medium"
          style={{ backgroundColor: "var(--color-primary-600)", color: "#fff" }}
        >
          {history.length}
        </span>
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div
            className="absolute right-0 top-full mt-2 w-80 max-h-96 overflow-y-auto rounded-xl border shadow-lg z-50"
            style={{
              backgroundColor: "var(--card-bg)",
              borderColor: "var(--border-color)",
              boxShadow: "var(--card-shadow-hover)",
            }}
          >
            <div
              className="sticky top-0 flex items-center justify-between px-4 py-3 border-b"
              style={{
                borderColor: "var(--border-color)",
                backgroundColor: "var(--card-bg)",
              }}
            >
              <span
                className="text-sm font-medium"
                style={{ color: "var(--text-primary)" }}
              >
                Edit History
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    onClear();
                    setIsOpen(false);
                  }}
                  className="p-1.5 rounded-md transition-colors cursor-pointer border-none"
                  style={{
                    color: "var(--text-tertiary)",
                    backgroundColor: "transparent",
                  }}
                  title="Clear all"
                >
                  <Trash2 size={14} />
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-md transition-colors cursor-pointer border-none"
                  style={{
                    color: "var(--text-tertiary)",
                    backgroundColor: "transparent",
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {storageWarning && (
              <p
                className="text-xs m-0 px-4 py-2 border-b"
                style={{
                  color: "#b45309",
                  backgroundColor: "rgba(180, 83, 9, 0.08)",
                  borderColor: "var(--border-color)",
                }}
              >
                {storageWarning}
              </p>
            )}

            <div className="p-2">
              {history.map((entry) => {
                // One localized cast over the opaque feature payload; the
                // fallback chain mirrors the legacy `entry.state?.x ||` reads.
                const labels = entry.state as PanelStateLabels | null | undefined;
                return (
                <div
                  key={entry.id}
                  className="flex items-center gap-3 p-2.5 rounded-lg mb-1 transition-colors group"
                  style={{ backgroundColor: "transparent" }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.backgroundColor =
                      "var(--bg-tertiary)")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.backgroundColor = "transparent")
                  }
                >
                  {entry.preview ? (
                    <img
                      src={entry.preview}
                      alt="Preview"
                      className="w-12 h-8 rounded object-cover border flex-shrink-0"
                      style={{ borderColor: "var(--border-color)" }}
                    />
                  ) : (
                    <div
                      className="w-12 h-8 rounded flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: "var(--bg-tertiary)" }}
                    >
                      <Clock
                        size={14}
                        style={{ color: "var(--text-tertiary)" }}
                      />
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <p
                      className="text-xs truncate m-0"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {labels?.text ||
                        labels?.topText ||
                        labels?.imageFilename ||
                        labels?.filter ||
                        "Untitled"}
                    </p>
                    <p
                      className="text-xs m-0 mt-0.5"
                      style={{ color: "var(--text-tertiary)" }}
                    >
                      {formatTime(entry.timestamp)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => {
                        // Entry came straight from `history` (JSON round-trip);
                        // the never-state assertion is erased at runtime.
                        onRestore(entry as HistoryEntry<never>);
                        setIsOpen(false);
                      }}
                      className="p-1.5 rounded-md transition-colors cursor-pointer border-none"
                      style={{
                        color: "var(--color-primary-500)",
                        backgroundColor: "transparent",
                      }}
                      title="Restore"
                    >
                      <RotateCcw size={14} />
                    </button>
                    <button
                      onClick={() => onDelete(entry.id)}
                      className="p-1.5 rounded-md transition-colors cursor-pointer border-none"
                      style={{
                        color: "#ef4444",
                        backgroundColor: "transparent",
                      }}
                      title="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
