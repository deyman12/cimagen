import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ChevronDown,
  Cpu,
  Download,
  HardDriveDownload,
  RotateCcw,
  Trash2,
} from "lucide-react";
import SEO from "../shared/ui/SEO.tsx";
import ErrorBanner from "../shared/ui/ErrorBanner.tsx";
import { bytesLabel } from "../shared/lib/fileValidation.ts";
import {
  buildModelInventory,
  capabilityStateText,
  type CapabilityReport,
  type CapabilityState,
  type ModelInventory,
} from "../shared/model/modelInventory.ts";
import { downloadModelsNow } from "../shared/model/modelGate.ts";
import {
  deleteModel,
  isVaultPersisted,
  isVaultSupported,
  requestVaultPersistence,
} from "../shared/model/modelVault.ts";

/**
 * `/storage-model` — the model lifecycle surface (QL-4, DEC-Q4-2).
 *
 * DEC-Q4-1 promises a user two things: that nothing is fetched without asking,
 * and that the bytes land somewhere they can see. This page is the second half.
 * It reports what the manifest measures against what the vault holds, and gives
 * the user the delete that makes "you can delete them later" true rather than a
 * sentence in a dialog.
 *
 * Three limits are stated on the page instead of smoothed over, because a
 * storage report that over-claims is worse than no report:
 * - a `remote` file (the MediaPipe loader, everything tesseract fetches inside
 *   its worker) is not checkable, so those rows say *cannot see*;
 * - removing here deletes CimaGen's copy, not the browser's own HTTP cache;
 * - consent is per session, so a reload asks again even with the bytes present.
 *
 * Opening this page fetches nothing. It reads Cache Storage and one
 * `localStorage` key, which is the DEC-Q4-1 condition the route is held to by
 * `tests/tools/storage-model.spec.ts`. The Download button is the second half of
 * that condition: it states the model and its size, so the click is the
 * confirmation and no dialog repeats it — which is only honest while the label is
 * `downloadBytes` (what the click moves, required runtimes included) rather than
 * the row's own measure.
 */

const cardStyle = {
  backgroundColor: "var(--card-bg)",
  border: "1px solid var(--border-color)",
  boxShadow: "var(--card-shadow)",
} as const;

const secondaryButtonStyle = {
  backgroundColor: "var(--bg-secondary)",
  color: "var(--text-primary)",
} as const;

const primaryButtonStyle = {
  backgroundColor: "var(--color-primary-600, #4c6ef5)",
  color: "#ffffff",
} as const;

/**
 * The destructive affordance. A neutral-gray `Remove` read as another toggle in a
 * row of equal-weight controls, which is the wrong verb for a button that deletes
 * bytes off the device: red-on-red is the one treatment that cannot be misread as
 * "expand" or "select" (Roadmap 05, Q5-2 finding 3). The accessible name stays
 * "Remove" so `storage-model.spec.ts` keeps matching the same button.
 */
const dangerButtonStyle = {
  backgroundColor: "rgba(220, 38, 38, 0.08)",
  color: "#dc2626",
  border: "1px solid rgba(220, 38, 38, 0.45)",
} as const;

/** The homepage accent-tile treatment, reused so this page reads as CimaGen. */
const accentTileStyle = {
  backgroundColor: "rgba(76, 110, 245, 0.08)",
  borderColor: "rgba(76, 110, 245, 0.18)",
  color: "var(--color-primary-700)",
} as const;

/** Status is first-class, so the tone has one owner keyed to the report state. */
const STATE_TONE: Record<CapabilityState, string> = {
  stored: "#16a34a",
  partial: "#d97706",
  "not-stored": "var(--text-tertiary)",
  unseeable: "#64748b",
};

const BUTTON =
  "inline-flex min-h-9 items-center gap-2 px-3 rounded-lg text-sm font-medium cursor-pointer border-none disabled:cursor-default disabled:opacity-60";

type Busy = { id: string; action: "download" | "remove" } | null;

export default function StorageModelPage() {
  const [inventory, setInventory] = useState<ModelInventory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState<Busy>(null);
  const [persisted, setPersisted] = useState<boolean>(false);

  // Nothing synchronous sets state here: `buildModelInventory` reports the
  // no-Cache-Storage case as `vaultSupported: false`, so the effect's first write
  // happens after an await rather than as a cascading render.
  const refresh = useCallback(async (): Promise<ModelInventory> => {
    const next = await buildModelInventory();
    setInventory(next);
    return next;
  }, []);

  useEffect(() => {
    let cancelled = false;
    void refresh().catch((cause: unknown) => {
      if (!cancelled) {
        setError(
          `Could not read stored model files: ${
            cause instanceof Error ? cause.message : "unknown error"
          }`,
        );
      }
    });
    void isVaultPersisted().then((value) => {
      if (!cancelled) setPersisted(value);
    });
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const onDownload = async (capability: CapabilityReport): Promise<void> => {
    const moved = capability.downloadBytes;
    setBusy({ id: capability.id, action: "download" });
    setError(null);
    try {
      await downloadModelsNow([capability.id]);
      setStatus(`${capability.label}: ${bytesLabel(moved)} stored on this device.`);
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : `Could not download ${capability.label}.`,
      );
    } finally {
      setBusy(null);
    }
  };

  const onRemove = async (capability: CapabilityReport): Promise<void> => {
    setBusy({ id: capability.id, action: "remove" });
    setError(null);
    let removed = 0;
    let bytes = 0;
    try {
      for (const file of capability.files) {
        if (file.presence !== "stored") continue;
        if (await deleteModel(file.url)) {
          removed += 1;
          bytes += file.bytes;
        }
      }
      setStatus(
        removed > 0
          ? `Removed ${removed} file${removed === 1 ? "" : "s"} (${bytesLabel(bytes)}) from ${capability.label}.`
          : `${capability.label} had nothing in CimaGen's storage to remove.`,
      );
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : `Could not remove ${capability.label}'s files.`,
      );
    } finally {
      setBusy(null);
    }
  };

  const onRemoveOrphan = async (url: string): Promise<void> => {
    setBusy({ id: url, action: "remove" });
    setError(null);
    try {
      const removed = await deleteModel(url);
      setStatus(removed ? "Removed that file." : "That file was already gone.");
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not remove that file.",
      );
    } finally {
      setBusy(null);
    }
  };

  const onPersist = async (): Promise<void> => {
    setError(null);
    const granted = await requestVaultPersistence();
    setPersisted(granted);
    setStatus(
      granted
        ? "This browser will try to keep the files. It can still clear them if you clear site data."
        : "This browser did not grant persistent storage — it may evict these files when it needs space.",
    );
  };

  const storedFiles = inventory
    ? inventory.capabilities.reduce(
        (total, capability) =>
          total +
          capability.files.filter((file) => file.presence === "stored").length,
        0,
      ) + inventory.orphans.length
    : 0;

  return (
    <div
      className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
      style={{ maxWidth: "900px", margin: "0 auto" }}
    >
      <SEO pageKey="storageModel" />

      <div className="mb-6">
        <Link
          to="/"
          className="inline-flex min-h-9 items-center gap-2 text-sm font-medium no-underline"
          style={{ color: "var(--color-primary-700)" }}
        >
          <ArrowLeft size={16} />
          <span>All tools</span>
        </Link>
      </div>

      <h1
        className="text-[2rem] sm:text-[2.4rem] leading-tight m-0"
        style={{
          color: "var(--text-primary)",
          // Owner Area 1: match the home-page "CimaGen" wordmark typeface so the
          // two brand headings read as one family across the app.
          fontFamily: '"InkfreeBrand", "DatatypeHero", sans-serif',
        }}
      >
        Model storage
      </h1>

      <p className="text-sm sm:text-base leading-7 mt-3 mb-6" style={{ color: "var(--text-secondary)" }}>
        Four tools run on a small neural model. Those files are on this device only
        because a download was confirmed — CimaGen never fetches one because a page
        was opened. This page lists what is here, how much it weighs, and lets you
        delete it. Removing a model costs a re-download, nothing else; your images
        are not stored here.
      </p>

      <ErrorBanner error={error} />

      <p
        role="status"
        aria-live="polite"
        className={`text-sm leading-6 mt-3 mb-0${status ? "" : " sr-only"}`}
        style={{ color: "var(--text-secondary)" }}
      >
        {status}
      </p>

      {!isVaultSupported() ? (
        <section
          className="mt-6 rounded-2xl p-5"
          style={cardStyle}
          aria-labelledby="storage-unsupported-title"
        >
          <h2 id="storage-unsupported-title" className="text-base font-semibold m-0" style={{ color: "var(--text-primary)" }}>
            This browser has no storage this page can read
          </h2>
          <p className="text-sm leading-6 mt-2 mb-0" style={{ color: "var(--text-secondary)" }}>
            Cache Storage is unavailable, so CimaGen cannot tell which model files
            are on this device, and a download is re-confirmed every session rather
            than remembered.
          </p>
        </section>
      ) : (
        <>
          <section
            className="mt-6 rounded-2xl p-5"
            style={cardStyle}
            aria-labelledby="storage-summary-title"
          >
            <h2 id="storage-summary-title" className="sr-only">
              Summary
            </h2>
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
              <p className="m-0 text-sm" style={{ color: "var(--text-secondary)" }}>
                <span
                  className="text-xl font-semibold tabular-nums mr-2"
                  style={{ color: "var(--text-primary)" }}
                >
                  {inventory ? bytesLabel(inventory.storedBytes) : "—"}
                </span>
                {/* The margin is visual only — a reader gets "0 Bin CimaGen's". */}
                {" "}
                in CimaGen&apos;s storage
                {inventory ? (
                  <>
                    {" "}
                    ({storedFiles} file{storedFiles === 1 ? "" : "s"}; this build
                    measures {bytesLabel(inventory.measuredBytes)} across
                    {" "}{inventory.capabilities.length} models and runtimes
                    {inventory.orphanBytes > 0 ? (
                      <>
                        ; {bytesLabel(inventory.orphanBytes)} of what is here is
                        from an older version
                      </>
                    ) : null}
                    )
                  </>
                ) : null}
              </p>
              <button
                type="button"
                onClick={onPersist}
                disabled={persisted}
                className={BUTTON}
                style={persisted ? secondaryButtonStyle : primaryButtonStyle}
              >
                <HardDriveDownload size={16} />
                <span>{persisted ? "Storage marked to keep" : "Ask the browser to keep these"}</span>
              </button>
            </div>
            <p className="text-xs leading-5 mt-3 mb-0" style={{ color: "var(--text-tertiary)" }}>
              {persisted
                ? "This browser agreed to treat the files as important. Clearing site data still removes them."
                : "Without this, a browser under storage pressure may evict the files, and the tool will ask to download them again. It is a request, not a guarantee."}
            </p>
          </section>

          <section className="mt-6" aria-labelledby="storage-models-title">
            <h2
              id="storage-models-title"
              className="text-lg font-semibold m-0 mb-3"
              style={{ color: "var(--text-primary)" }}
            >
              Models and runtimes
            </h2>
            <ul className="m-0 p-0 list-none flex flex-col gap-3">
              {inventory?.capabilities.map((capability) => (
                <ModelCard
                  key={capability.id}
                  capability={capability}
                  busy={busy}
                  onDownload={onDownload}
                  onRemove={onRemove}
                />
              ))}
            </ul>
          </section>

          {inventory && inventory.orphans.length > 0 ? (
            <section className="mt-8" aria-labelledby="storage-orphans-title">
              <h2
                id="storage-orphans-title"
                className="text-lg font-semibold m-0 mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Files from an older version
              </h2>
              <p className="text-sm leading-6 mt-0 mb-3" style={{ color: "var(--text-secondary)" }}>
                {inventory.orphans.length} file{inventory.orphans.length === 1 ? "" : "s"}{" "}
                {inventory.orphans.length === 1 ? "is" : "are"} still stored here but no
                longer in this build&apos;s manifest — usually a model a previous version
                downloaded. Nothing loads them; they only take space.
              </p>
              <ul className="m-0 p-0 list-none flex flex-col gap-2">
                {inventory.orphans.map((orphan) => (
                  <li
                    key={orphan.url}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl px-4 py-3"
                    style={cardStyle}
                  >
                    <span className="min-w-0 text-xs" style={{ color: "var(--text-secondary)" }}>
                      {decodeURIComponent(orphan.url.split("/").pop() || orphan.url)}
                      {orphan.bytes !== null ? (
                        <span className="tabular-nums ml-2" style={{ color: "var(--text-tertiary)" }}>
                          {bytesLabel(orphan.bytes)}
                        </span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onRemoveOrphan(orphan.url)}
                      disabled={busy !== null}
                      className={BUTTON}
                      style={dangerButtonStyle}
                    >
                      <Trash2 size={16} />
                      <span>Remove</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="mt-8" aria-labelledby="storage-notes-title">
            <h2
              id="storage-notes-title"
              className="text-lg font-semibold m-0 mb-2"
              style={{ color: "var(--text-primary)" }}
            >
              What this page can and cannot tell you
            </h2>
            <ul
              className="m-0 p-0 list-disc pl-5 flex flex-col gap-2 text-sm leading-6"
              style={{ color: "var(--text-secondary)" }}
            >
              <li>
                Removing a model deletes CimaGen&apos;s copy. The browser keeps its own
                HTTP cache, and emptying that is a browser setting this page cannot reach
                — so a re-download may transfer less than the size listed here.
              </li>
              <li>
                Some files are fetched by code CimaGen does not own: the MediaPipe WASM
                loader arrives through a <code>&lt;script&gt;</code> tag, and every
                tesseract file inside its worker. The app can neither see nor delete those,
                which is why those rows say so instead of reporting a size.
              </li>
              <li>
                A download is confirmed once per browsing session. With the files already
                here, a tool loads them without asking; after a reload, a tool that needs a
                file the app cannot see asks again.
              </li>
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

/**
 * One model or runtime. Compact by default: identity, a first-class status and the
 * size live on the row; the per-file breakdown and the tools that consume it are
 * progressive disclosure (Roadmap 05, Q5-2 finding 3). The card keeps its `<h3>`
 * label because `storage-model.spec.ts` locates the row by `heading level 3`, and
 * the honest "fetched outside CimaGen" count stays on the visible row so a collapsed
 * `<details>` can never hide the one disclosure the page may not bury.
 */
function ModelCard({
  capability,
  busy,
  onDownload,
  onRemove,
}: {
  capability: CapabilityReport;
  busy: Busy;
  onDownload: (capability: CapabilityReport) => Promise<void>;
  onRemove: (capability: CapabilityReport) => Promise<void>;
}) {
  const unseeableCount = capability.files.filter(
    (file) => file.presence === "unseeable",
  ).length;
  const runtimeRider =
    capability.downloadBytes > (capability.missingBytes ?? 0)
      ? capability.downloadBytes - (capability.missingBytes ?? 0)
      : 0;

  return (
    <li className="rounded-2xl p-4 sm:p-5" style={cardStyle}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex items-center gap-3">
          <div
            className="w-11 h-11 rounded-lg border flex items-center justify-center flex-shrink-0"
            style={accentTileStyle}
          >
            <Cpu size={20} />
          </div>
          <div className="min-w-0">
            <h3
              className="text-base font-semibold m-0 leading-6"
              style={{ color: "var(--text-primary)" }}
            >
              {capability.label}
            </h3>
            <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1.5">
              <StatusPill state={capability.state} text={capabilityStateText(capability)} />
              <span className="text-xs tabular-nums" style={{ color: "var(--text-tertiary)" }}>
                {bytesLabel(capability.storedBytes)} of {bytesLabel(capability.ownBytes)} here
              </span>
              {runtimeRider > 0 ? (
                <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                  · a download here also pulls {bytesLabel(runtimeRider)} of runtime this model needs
                </span>
              ) : null}
              {unseeableCount > 0 ? (
                <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                  · {unseeableCount} file{unseeableCount === 1 ? "" : "s"} fetched outside CimaGen
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {capability.downloadBytes > 0 ? (
            <button
              type="button"
              onClick={() => void onDownload(capability)}
              disabled={busy !== null}
              className={BUTTON}
              style={primaryButtonStyle}
            >
              <Download size={16} />
              <span>
                {busy?.id === capability.id && busy.action === "download"
                  ? "Downloading"
                  : `Download ${bytesLabel(capability.downloadBytes)}`}
              </span>
            </button>
          ) : null}
          {capability.storedBytes > 0 ? (
            <button
              type="button"
              onClick={() => void onRemove(capability)}
              disabled={busy !== null}
              className={BUTTON}
              style={dangerButtonStyle}
            >
              <Trash2 size={16} />
              <span>Remove</span>
            </button>
          ) : null}
          {capability.state === "unseeable" ? (
            <Link
              to={capability.tools[0] || "/"}
              className={BUTTON}
              style={secondaryButtonStyle}
            >
              <RotateCcw size={16} />
              <span>Fetch from the tool</span>
            </Link>
          ) : null}
        </div>
      </div>

      {capability.files.length > 1 ? <FileBreakdown capability={capability} /> : null}
    </li>
  );
}

/** The state, as a dot + the same words the report owns — status is first-class. */
function StatusPill({ state, text }: { state: CapabilityState; text: string }) {
  const tone = STATE_TONE[state];
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-medium"
      style={{ color: state === "stored" ? tone : "var(--text-secondary)" }}
    >
      <span
        aria-hidden="true"
        className="w-2 h-2 rounded-full flex-shrink-0"
        style={
          state === "not-stored"
            ? { border: "1.5px solid var(--text-tertiary)" }
            : { backgroundColor: tone }
        }
      />
      {text}
    </span>
  );
}

/**
 * Per-file sizes, shard breakdown and the consuming tools, collapsed by default.
 * The unseeable file's own word here is "managed outside CimaGen", deliberately not
 * the "fetched outside CimaGen" phrase — that one must remain on the visible row, so
 * it is not repeated inside a region a test may read while closed.
 */
function FileBreakdown({ capability }: { capability: CapabilityReport }) {
  return (
    <details className="mt-3 group">
      <summary
        className="flex items-center gap-1.5 min-h-9 cursor-pointer list-none select-none text-xs font-medium"
        style={{ color: "var(--color-primary-700)" }}
      >
        <ChevronDown
          size={14}
          className="transition-transform duration-200 group-open:rotate-180"
        />
        <span>{capability.files.length} files</span>
      </summary>
      <ul
        className="mt-2 mb-0 p-0 list-none flex flex-col gap-1.5 rounded-xl px-3 py-2.5"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      >
        {capability.files.map((file) => (
          <li key={file.url} className="flex items-baseline justify-between gap-3 text-xs">
            <span style={{ color: "var(--text-secondary)" }}>
              {file.label}{" "}
              <span style={{ color: "var(--text-tertiary)" }}>
                {file.presence === "stored"
                  ? "(on device)"
                  : file.presence === "not-stored"
                    ? "(not downloaded)"
                    : "(managed outside CimaGen)"}
              </span>
            </span>
            <span className="tabular-nums" style={{ color: "var(--text-tertiary)" }}>
              {bytesLabel(file.bytes)}
            </span>
          </li>
        ))}
        {capability.tools.length > 0 ? (
          <li
            className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs pt-2 mt-1 border-t"
            style={{ borderColor: "var(--border-color)" }}
          >
            <span style={{ color: "var(--text-tertiary)" }}>Used by</span>
            {capability.tools.map((tool) => (
              <Link
                key={tool}
                to={tool}
                className="no-underline"
                style={{ color: "var(--color-primary-700)" }}
              >
                {tool.replace(/^\//, "")}
              </Link>
            ))}
          </li>
        ) : null}
      </ul>
    </details>
  );
}
