import { useEffect, useRef, useSyncExternalStore } from "react";
import { Check, Download, X } from "lucide-react";
import { bytesLabel } from "../lib/fileValidation.ts";
import {
  approveModels,
  cancelModels,
  getGateSnapshot,
  subscribeGate,
  type ModelConsentFile,
} from "../model/modelGate.ts";

/**
 * DEC-Q4-1 consent step: the one place a model download is agreed to.
 *
 * The dialog names each file and its measured size and does not start the
 * request until Download is pressed, so "which model, how big, where does it
 * go" is answered before a byte moves. Cancel rejects the waiting load with
 * `ModelDownloadDeclinedError`, which the calling tool shows as its own error —
 * the tool never silently proceeds without the model.
 */
export default function ModelConsentDialog() {
  const snapshot = useSyncExternalStore(subscribeGate, getGateSnapshot);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<Element | null>(null);
  const open = snapshot.request !== null;

  useEffect(() => {
    if (!open) return undefined;
    restoreFocusRef.current = document.activeElement;
    dialogRef.current?.focus();
    return () => {
      const previous = restoreFocusRef.current;
      restoreFocusRef.current = null;
      if (previous instanceof HTMLElement && previous.isConnected) {
        previous.focus();
      }
    };
  }, [open]);

  if (!snapshot.request) {
    return null;
  }

  const { request, phase, doneFiles, totalFiles, currentLabel } = snapshot;
  const downloading = phase === "downloading";
  const ready = phase === "ready";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          cancelModels();
          return;
        }
        if (event.key === "Tab") {
          trapFocus(event, dialogRef.current);
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="model-consent-title"
        aria-describedby="model-consent-note"
        tabIndex={-1}
        className="w-full max-w-lg rounded-2xl p-5 animate-fade-in outline-none"
        style={{
          backgroundColor: "var(--card-bg)",
          border: "1px solid var(--border-color)",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <h2
            id="model-consent-title"
            className="text-lg font-semibold m-0"
            style={{ color: "var(--text-primary)" }}
          >
            {ready
              ? "Model files ready"
              : downloading
                ? "Downloading model files"
                : "Download model files?"}
          </h2>
          {ready ? (
            <span
              aria-hidden="true"
              className="flex items-center justify-center w-8 h-8 rounded-lg"
              style={{ backgroundColor: "rgba(22, 163, 74, 0.12)", color: "#16a34a" }}
            >
              <Check size={16} />
            </span>
          ) : (
            <button
              type="button"
              onClick={cancelModels}
              aria-label={downloading ? "Cancel download" : "Close"}
              className="flex items-center justify-center w-8 h-8 rounded-lg border-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-secondary)",
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        <p
          id="model-consent-note"
          className="text-sm leading-6 mt-2 mb-4"
          style={{ color: "var(--text-secondary)" }}
        >
          {ready
            ? "All of these files are stored on this device. CimaGen will load them without asking again this session."
            : downloading
              ? `CimaGen is fetching these files now. ${doneFiles} of ${totalFiles} are stored on this device.`
              : `Nothing has been fetched yet. Downloading contacts ${sourceHosts(request.files)} and keeps the files on this device, where you can delete them later.`}
        </p>

        <ul className="m-0 mb-4 p-0 list-none flex flex-col gap-2">
          {request.capabilities.map((capability) => (
            <li key={capability.id}>
              <p
                className="text-sm font-medium m-0"
                style={{ color: "var(--text-primary)" }}
              >
                {capability.label}
              </p>
              <ul className="m-0 mt-1 p-0 list-none flex flex-col gap-1">
                {capabilityFiles(capability.id, request.files).map((file) => (
                  <li
                    key={file.url}
                    className="flex items-baseline justify-between gap-3 text-xs"
                  >
                    <span style={{ color: "var(--text-tertiary)" }}>
                      {file.label}
                      {downloading && file.label === currentLabel
                        ? " — downloading"
                        : ""}
                    </span>
                    <span
                      className="tabular-nums"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {bytesLabel(file.bytes)}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-end gap-3">
          {!ready ? (
            <button
              type="button"
              onClick={cancelModels}
              className="min-h-9 px-4 rounded-lg text-sm font-medium cursor-pointer border-none"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-primary)",
              }}
            >
              {downloading ? "Cancel" : "Not now"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={approveModels}
            disabled={downloading || ready}
            className="inline-flex min-h-9 items-center gap-2 px-4 rounded-lg text-sm font-medium cursor-pointer border-none disabled:cursor-default disabled:opacity-60"
            style={{
              backgroundColor: ready
                ? "rgba(22, 163, 74, 0.12)"
                : "var(--color-primary-600, #4c6ef5)",
              color: ready ? "#16a34a" : "#ffffff",
            }}
          >
            {ready ? <Check size={16} /> : <Download size={16} />}
            <span>
              {ready
                ? "Stored on this device"
                : downloading
                  ? "Downloading"
                  : `Download ${bytesLabel(request.totalBytes)}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** Files this capability declares; a shared runtime lists under its own group. */
function capabilityFiles(
  capabilityId: string,
  files: ModelConsentFile[],
): ModelConsentFile[] {
  return files.filter((file) => file.capabilityId === capabilityId);
}

function sourceHosts(files: ModelConsentFile[]): string {
  const hosts = [...new Set(files.map((file) => file.host))].filter(Boolean);
  return hosts.length > 0 ? hosts.join(" and ") : "this site";
}

function trapFocus(
  event: React.KeyboardEvent<HTMLDivElement>,
  container: HTMLElement | null,
): void {
  if (!container) return;
  const focusables = [
    ...container.querySelectorAll<HTMLElement>("button, [href], input, select, textarea"),
  ].filter((element) => !element.hasAttribute("disabled"));
  if (focusables.length === 0) return;

  const first = focusables[0]!;
  const last = focusables[focusables.length - 1]!;
  const active = document.activeElement;

  if (event.shiftKey && (active === first || active === container)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}
