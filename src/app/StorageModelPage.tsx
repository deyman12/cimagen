import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Cpu,
  Download,
  Eraser,
  HardDriveDownload,
  Languages,
  RotateCcw,
  ScanFace,
  ScanText,
  Sparkles,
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
 * Opening this page fetches nothing. It reads Cache Storage, one `localStorage`
 * key and the browser's own storage estimate, which is the DEC-Q4-1 condition
 * the route is held to by `tests/tools/storage-model.spec.ts`. The Download
 * button is the second half of that condition: it states the model and its
 * size, so the click is the confirmation and no dialog repeats it — which is
 * only honest while the label is `downloadBytes` (what the click moves,
 * required runtimes included) rather than the row's own measure.
 *
 * The owner redesign rebuilt the layout only: an overview card, two columns of model
 * cards (runtimes/detectors beside the upscalers, with the OCR set below) and a
 * collapsible notes panel. Every sentence a row may not bury — the shared
 * runtime a download also pulls, the files fetched outside CimaGen — stays on
 * the visible row, so nothing above-the-fold depends on opening a disclosure.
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
 * The destructive affordance. A neutral-gray `Remove` read as another toggle in
 * a row of equal-weight controls, which is the wrong verb for a button that
 * deletes bytes off the device: red-on-red is the one treatment that cannot be
 * misread as "expand" or "select". The accessible name stays "Remove" so
 * `storage-model.spec.ts` keeps matching the same button.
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

const GREEN = "#16a34a";

/** Status is first-class, so the tone has one owner keyed to the report state. */
const STATE_TONE: Record<CapabilityState, string> = {
  stored: GREEN,
  partial: "#d97706",
  "not-stored": "var(--text-tertiary)",
  unseeable: "#64748b",
};

const BUTTON =
  "inline-flex min-h-9 items-center gap-2 px-3 rounded-lg text-sm font-medium cursor-pointer border-none disabled:cursor-default disabled:opacity-60";

/**
 * What each capability is for, in one sentence. This is page copy, not a
 * manifest field: a capability a future build adds still renders (with no
 * sentence) rather than disappearing behind a map miss.
 */
const CAPABILITY_BLURB: Record<string, string> = {
  "mediapipe-runtime":
    "The shared WebAssembly runtime both MediaPipe tools load before they can read an image.",
  "face-detection":
    "Finds faces on-device so Face Blur can place its mask without uploading the photo.",
  "background-removal":
    "Separates the main subject from its background for the Background Remover's cutout.",
  "ocr-runtime":
    "The tesseract.js worker and WebAssembly core the OCR reader fetches inside its own worker.",
  "ocr-eng": "English traineddata for on-device text recognition.",
  "ocr-ind": "Indonesian traineddata for on-device text recognition.",
};

/**
 * One icon per capability family; distinct enough to scan without reading.
 * A glyph component rather than a `const Icon = pick(id)` lookup: choosing a
 * component type during render is what the `static-components` rule refuses,
 * and the switch is the same information spelled where the rule can read it.
 */
function CapabilityGlyph({ id, size }: { id: string; size: number }) {
  const props = { size, "aria-hidden": true } as const;
  if (id.startsWith("upscale-")) return <Sparkles {...props} />;
  if (id === "face-detection") return <ScanFace {...props} />;
  if (id === "background-removal") return <Eraser {...props} />;
  if (id === "ocr-runtime") return <ScanText {...props} />;
  if (id.startsWith("ocr-")) return <Languages {...props} />;
  return <Cpu {...props} />;
}

function blurbFor(id: string): string | null {
  if (CAPABILITY_BLURB[id]) return CAPABILITY_BLURB[id]!;
  if (id.startsWith("upscale-"))
    return "One ESRGAN weights set; the upscaler loads the variant you choose.";
  return null;
}

/**
 * The page's three groups, derived from the ids the manifest already uses so a
 * new capability can never fall out of every column:
 * - `upscale-*` are the upscaler weights;
 * - `ocr-*` is the language/utility set;
 * - everything else is a runtime or a detector.
 */
function groupCapabilities(capabilities: CapabilityReport[]) {
  return {
    runtimes: capabilities.filter(
      (capability) =>
        !capability.id.startsWith("upscale-") &&
        !capability.id.startsWith("ocr-"),
    ),
    upscalers: capabilities.filter((capability) =>
      capability.id.startsWith("upscale-"),
    ),
    utilities: capabilities.filter((capability) =>
      capability.id.startsWith("ocr-"),
    ),
  };
}

type Busy = { id: string; action: "download" | "remove" } | null;

export default function StorageModelPage() {
  const [inventory, setInventory] = useState<ModelInventory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState<Busy>(null);
  const [persisted, setPersisted] = useState<boolean>(false);
  const [quota, setQuota] = useState<number | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);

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
    // `estimate()` is a read of the browser's own accounting, not a model
    // request: no network, no vault write. An unsupported browser keeps the
    // bar unmeasured instead of inventing a limit.
    if (typeof navigator.storage?.estimate === "function") {
      navigator.storage
        .estimate()
        .then((estimate) => {
          if (!cancelled && typeof estimate.quota === "number") {
            setQuota(estimate.quota);
          }
        })
        .catch(() => {
          if (!cancelled) setQuota(null);
        });
    }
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
      setStatus(
        `${capability.label}: ${bytesLabel(moved)} stored on this device.`,
      );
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

  /**
   * Clear-cache is the whole-vault delete, so it is two-step: the first click
   * states what would go, the second does it. A single click here would be the
   * same affordance as a row's Remove while destroying every row at once.
   */
  const onClearCache = async (): Promise<void> => {
    if (!inventory || inventory.storedBytes === 0) return;
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    const bytes = inventory.storedBytes;
    setBusy({ id: "vault", action: "remove" });
    setError(null);
    setConfirmClear(false);
    let removed = 0;
    try {
      const urls = [
        ...inventory.capabilities.flatMap((capability) =>
          capability.files
            .filter((file) => file.presence === "stored")
            .map((file) => file.url),
        ),
        ...inventory.orphans.map((orphan) => orphan.url),
      ];
      for (const url of urls) {
        if (await deleteModel(url)) removed += 1;
      }
      setStatus(
        `Cleared ${removed} file${removed === 1 ? "" : "s"} (${bytesLabel(bytes)}) from CimaGen's model cache. The browser's own HTTP cache is separate.`,
      );
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not clear the cache.",
      );
    } finally {
      setBusy(null);
    }
  };

  const storedFiles = inventory
    ? inventory.capabilities.reduce(
        (total, capability) =>
          total +
          capability.files.filter((file) => file.presence === "stored").length,
        0,
      ) + inventory.orphans.length
    : 0;

  const groups = inventory
    ? groupCapabilities(inventory.capabilities)
    : { runtimes: [], upscalers: [], utilities: [] };

  const usedBytes = inventory?.storedBytes ?? 0;
  const percentOfQuota =
    quota && quota > 0 ? Math.min(100, (usedBytes / quota) * 100) : 0;

  return (
    <div
      className="w-full px-4 sm:px-6 lg:px-8 py-8 animate-fade-in"
      style={{ maxWidth: "1100px", margin: "0 auto" }}
    >
      <SEO pageKey="storageModel" />

      <div className="mb-4">
        <Link
          to="/"
          className="inline-flex min-h-9 items-center gap-2 text-sm font-medium no-underline"
          style={{ color: "var(--color-primary-700)" }}
        >
          <ArrowLeft size={16} aria-hidden="true" focusable="false" />
          <span>Back to tools</span>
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
        Model Storage
      </h1>

      <p
        className="text-sm sm:text-base leading-7 mt-3 mb-6"
        style={{ color: "var(--text-secondary)" }}
      >
        Four tools run on a small neural model. Those files live in this
        browser&apos;s own cache, on this device only, and only because a
        download was confirmed — CimaGen never fetches one because a page was
        opened, and no image ever leaves the device. This page shows what is
        cached, what it weighs, and lets you delete it. Removing a model costs a
        re-download, nothing else.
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
          <h2
            id="storage-unsupported-title"
            className="text-base font-semibold m-0"
            style={{ color: "var(--text-primary)" }}
          >
            This browser has no storage this page can read
          </h2>
          <p
            className="text-sm leading-6 mt-2 mb-0"
            style={{ color: "var(--text-secondary)" }}
          >
            Cache Storage is unavailable, so CimaGen cannot tell which model
            files are on this device, and a download is re-confirmed every
            session rather than remembered.
          </p>
        </section>
      ) : (
        <>
          <section
            className="mt-6 rounded-2xl p-5 sm:p-6"
            style={cardStyle}
            aria-labelledby="storage-overview-title"
          >
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 flex-1">
                <h2
                  id="storage-overview-title"
                  className="text-lg font-semibold m-0"
                  style={{ color: "var(--text-primary)" }}
                >
                  OS &amp; Browser Storage
                </h2>

                <div
                  className="mt-3 h-2.5 w-full rounded-full overflow-hidden"
                  style={{ backgroundColor: "var(--bg-tertiary)" }}
                  role="meter"
                  aria-label="CimaGen model cache usage against the browser's storage estimate"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(percentOfQuota)}
                  aria-valuetext={`${bytesLabel(usedBytes)} used of ${
                    quota === null ? "an unknown estimate" : bytesLabel(quota)
                  }`}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{
                      width: `${percentOfQuota}%`,
                      minWidth: usedBytes > 0 ? "0.5rem" : 0,
                      backgroundColor: "var(--color-primary-600)",
                    }}
                  />
                </div>

                <p
                  className="m-0 mt-2 text-sm tabular-nums"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                    {bytesLabel(usedBytes)}
                  </span>{" "}
                  used of{" "}
                  {quota === null
                    ? "an unknown browser estimate"
                    : `${bytesLabel(quota)} estimate`}
                </p>

                <p
                  className="m-0 mt-2 text-sm leading-6"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <span
                    className="text-xl font-semibold tabular-nums mr-2"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {inventory ? bytesLabel(inventory.storedBytes) : "—"}
                  </span>
                  {/* The margin is visual only — a reader gets "0 Bin CimaGen's". */}{" "}
                  in CimaGen&apos;s storage
                  {inventory ? (
                    <>
                      {" "}
                      ({storedFiles} file{storedFiles === 1 ? "" : "s"}; this
                      build measures {bytesLabel(inventory.measuredBytes)}{" "}
                      across {inventory.capabilities.length} models and runtimes
                      {inventory.orphanBytes > 0 ? (
                        <>
                          ; {bytesLabel(inventory.orphanBytes)} of what is here
                          is from an older version
                        </>
                      ) : null}
                      )
                    </>
                  ) : null}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <button
                    type="button"
                    onClick={onPersist}
                    disabled={persisted}
                    className={BUTTON}
                    style={secondaryButtonStyle}
                  >
                    <HardDriveDownload size={16} aria-hidden="true" />
                    <span>
                      {persisted
                        ? "Storage marked to keep"
                        : "Ask the browser to keep these"}
                    </span>
                  </button>
                  <p
                    className="text-xs leading-5 m-0 max-w-lg"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {persisted
                      ? "This browser agreed to treat the files as important. Clearing site data still removes them."
                      : "Without this, a browser under storage pressure may evict the files. It is a request, not a guarantee."}
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-stretch gap-2 lg:items-end lg:shrink-0">
                {confirmClear ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onClearCache()}
                      disabled={busy !== null}
                      className={BUTTON}
                      style={dangerButtonStyle}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      <span>Confirm clear ({bytesLabel(usedBytes)})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className={BUTTON}
                      style={secondaryButtonStyle}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onClearCache()}
                    disabled={usedBytes === 0 || busy !== null}
                    className={BUTTON}
                    style={dangerButtonStyle}
                  >
                    <Eraser size={16} aria-hidden="true" />
                    <span>Clear cache to free space</span>
                  </button>
                )}

                <a
                  href="#storage-notes"
                  onClick={() => setNotesOpen(true)}
                  className="text-xs font-medium underline underline-offset-4 lg:text-right min-h-9 inline-flex items-center lg:justify-end"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Why is this here?
                </a>
              </div>
            </div>
          </section>

          <section className="mt-9" aria-labelledby="storage-models-title">
            <h2
              id="storage-models-title"
              className="text-2xl font-semibold m-0 mb-5"
              style={{ color: "var(--text-primary)" }}
            >
              Models and Runtimes
            </h2>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <section aria-labelledby="storage-runtimes-title">
                <h3
                  id="storage-runtimes-title"
                  className="text-sm font-semibold uppercase tracking-wide m-0 mb-3"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  Runtimes &amp; Detectors
                </h3>
                <ul className="m-0 p-0 list-none flex flex-col gap-3">
                  {groups.runtimes.map((capability) => (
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

              <section aria-labelledby="storage-upscalers-title">
                <h3
                  id="storage-upscalers-title"
                  className="text-sm font-semibold uppercase tracking-wide m-0 mb-3"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  Upscalers
                </h3>
                <ul className="m-0 p-0 list-none flex flex-col gap-3">
                  {groups.upscalers.map((capability) => (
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
            </div>
          </section>

          <section className="mt-9" aria-labelledby="storage-utilities-title">
            <h2
              id="storage-utilities-title"
              className="text-lg font-semibold m-0 mb-4"
              style={{ color: "var(--text-primary)" }}
            >
              Utilities &amp; Language
            </h2>
            <ul className="m-0 p-0 list-none grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {groups.utilities.map((capability) => (
                <ModelCard
                  key={capability.id}
                  capability={capability}
                  busy={busy}
                  onDownload={onDownload}
                  onRemove={onRemove}
                  dense
                />
              ))}
            </ul>
          </section>

          {inventory && inventory.orphans.length > 0 ? (
            <section className="mt-9" aria-labelledby="storage-orphans-title">
              <h2
                id="storage-orphans-title"
                className="text-lg font-semibold m-0 mb-1"
                style={{ color: "var(--text-primary)" }}
              >
                Files from an older version
              </h2>
              <p
                className="text-sm leading-6 mt-0 mb-3"
                style={{ color: "var(--text-secondary)" }}
              >
                {inventory.orphans.length} file
                {inventory.orphans.length === 1 ? "" : "s"}{" "}
                {inventory.orphans.length === 1 ? "is" : "are"} still stored
                here but no longer in this build&apos;s manifest — usually a
                model a previous version downloaded. Nothing loads them; they
                only take space.
              </p>
              <ul className="m-0 p-0 list-none flex flex-col gap-2">
                {inventory.orphans.map((orphan) => (
                  <li
                    key={orphan.url}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl px-4 py-3"
                    style={cardStyle}
                  >
                    <span
                      className="min-w-0 text-xs"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {decodeURIComponent(
                        orphan.url.split("/").pop() || orphan.url,
                      )}
                      {orphan.bytes !== null ? (
                        <span
                          className="tabular-nums ml-2"
                          style={{ color: "var(--text-tertiary)" }}
                        >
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
                      <Trash2 size={16} aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <details
            id="storage-notes"
            open={notesOpen}
            onToggle={(event) => setNotesOpen(event.currentTarget.open)}
            className="mt-9 rounded-2xl scroll-mt-24 group"
            style={cardStyle}
          >
            <summary className="flex items-center justify-between gap-3 min-h-12 px-5 py-4 cursor-pointer list-none select-none">
              <h2
                className="text-lg font-semibold m-0"
                style={{ color: "var(--text-primary)" }}
              >
                What this page can and cannot tell you
              </h2>
              <ChevronDown
                size={18}
                aria-hidden="true"
                className="flex-shrink-0 transition-transform duration-200 group-open:rotate-180"
                style={{ color: "var(--text-tertiary)" }}
              />
            </summary>
            <ul
              className="m-0 mx-5 mb-5 p-0 list-disc pl-5 flex flex-col gap-2 text-sm leading-6"
              style={{ color: "var(--text-secondary)" }}
            >
              <li>
                The bar&apos;s upper number is the browser&apos;s estimate for
                this whole origin, not a quota CimaGen set. The lower sentence
                is the cache this app can actually see and measure; the two
                differ by the browser&apos;s own bookkeeping and by the HTTP
                cache, which this page cannot read.
              </li>
              <li>
                Removing a model deletes CimaGen&apos;s copy. The browser keeps
                its own HTTP cache, and emptying that is a browser setting this
                page cannot reach — so a re-download may transfer less than the
                size listed here.
              </li>
              <li>
                Some files are fetched by code CimaGen does not own: the
                MediaPipe WASM loader arrives through a{" "}
                <code>&lt;script&gt;</code> tag, and every tesseract file inside
                its worker. The app can neither see nor delete those, which is
                why those rows say so instead of reporting a size.
              </li>
              <li>
                A download is confirmed once per browsing session. With the
                files already here, a tool loads them without asking; after a
                reload, a tool that needs a file the app cannot see asks again.
              </li>
              <li>
                Asking the browser to keep the files only changes how likely
                eviction is. It does not make the cache permanent, and clearing
                site data always removes it.
              </li>
            </ul>
          </details>
        </>
      )}
    </div>
  );
}

/**
 * One model or runtime. Identity, a first-class status and the size live on the
 * row; the per-file breakdown and the tools that consume it are progressive
 * disclosure. The card keeps its `<h4>` label because `storage-model.spec.ts`
 * locates the row by heading, and the honest "fetched outside CimaGen" count
 * stays on the visible row so a collapsed `<details>` can never hide the one
 * disclosure the page may not bury.
 *
 * `dense` is the utilities/language variant: the same structure in a smaller
 * type scale, because those three cards sit side by side instead of stacked.
 */
function ModelCard({
  capability,
  busy,
  onDownload,
  onRemove,
  dense = false,
}: {
  capability: CapabilityReport;
  busy: Busy;
  onDownload: (capability: CapabilityReport) => Promise<void>;
  onRemove: (capability: CapabilityReport) => Promise<void>;
  dense?: boolean;
}) {
  const blurb = blurbFor(capability.id);
  const unseeableCount = capability.files.filter(
    (file) => file.presence === "unseeable",
  ).length;
  const runtimeRider =
    capability.downloadBytes > (capability.missingBytes ?? 0)
      ? capability.downloadBytes - (capability.missingBytes ?? 0)
      : 0;
  const stored = capability.state === "stored";
  const stateText = capabilityStateText(capability);

  return (
    <li
      className={`rounded-2xl ${dense ? "p-4" : "p-4 sm:p-5"} h-full`}
      style={cardStyle}
    >
      <div className="flex items-start gap-3">
        <div
          className={`${dense ? "w-9 h-9" : "w-10 h-10"} rounded-lg border flex items-center justify-center flex-shrink-0`}
          style={accentTileStyle}
          aria-hidden="true"
        >
          <CapabilityGlyph id={capability.id} size={dense ? 17 : 19} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <h4
              className={`${dense ? "text-sm" : "text-base"} font-semibold m-0 leading-6`}
              style={{ color: "var(--text-primary)" }}
            >
              {capability.label}
            </h4>
            <StatusPill
              state={capability.state}
              text={
                stored
                  ? `${stateText} (${bytesLabel(capability.storedBytes)})`
                  : stateText
              }
            />
          </div>

          {blurb ? (
            <p
              className="text-xs leading-5 m-0 mt-1"
              style={{ color: "var(--text-secondary)" }}
            >
              {blurb}
            </p>
          ) : null}

          <p
            className="text-xs leading-5 m-0 mt-1.5 tabular-nums"
            style={{ color: "var(--text-tertiary)" }}
          >
            {bytesLabel(capability.ownBytes)} in total
            {runtimeRider > 0 ? (
              <>
                {" "}
                · a download here also pulls {bytesLabel(runtimeRider)} of
                runtime this model needs
              </>
            ) : null}
            {unseeableCount > 0 ? (
              <>
                {" "}
                · {unseeableCount} file{unseeableCount === 1 ? "" : "s"}{" "}
                fetched outside CimaGen
              </>
            ) : null}
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <FileBreakdown capability={capability} />

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              {capability.downloadBytes > 0 ? (
                <button
                  type="button"
                  onClick={() => void onDownload(capability)}
                  disabled={busy !== null}
                  className={BUTTON}
                  style={primaryButtonStyle}
                >
                  <Download size={16} aria-hidden="true" />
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
                  <Trash2 size={16} aria-hidden="true" />
                  <span>Remove</span>
                </button>
              ) : null}
              {capability.state === "unseeable" ? (
                <Link
                  to={capability.tools[0] || "/"}
                  className={BUTTON}
                  style={secondaryButtonStyle}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  <span>Fetch from the tool</span>
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

/**
 * The state, first-class: a green check for stored bytes, a tone-keyed dot for
 * the states that are not "done", and the exact words `capabilityStateText`
 * owns so the wording has one owner.
 */
function StatusPill({ state, text }: { state: CapabilityState; text: string }) {
  const tone = STATE_TONE[state];
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-medium"
      style={{
        color: state === "stored" ? tone : "var(--text-secondary)",
      }}
    >
      {state === "stored" ? (
        <Check
          size={13}
          aria-hidden="true"
          className="flex-shrink-0"
          strokeWidth={3}
        />
      ) : (
        <span
          aria-hidden="true"
          className="w-2 h-2 rounded-full flex-shrink-0"
          style={
            state === "not-stored"
              ? { border: "1.5px solid var(--text-tertiary)" }
              : { backgroundColor: tone }
          }
        />
      )}
      {text}
    </span>
  );
}

/**
 * Per-file sizes, shard breakdown and the consuming tools, collapsed by default.
 * The unseeable file's own word here is "managed outside CimaGen", deliberately
 * not the "fetched outside CimaGen" phrase — that one must remain on the visible
 * row, so it is not repeated inside a region a test may read while closed.
 */
function FileBreakdown({ capability }: { capability: CapabilityReport }) {
  return (
    <details className="group">
      <summary
        className="flex items-center gap-1.5 min-h-9 cursor-pointer list-none select-none text-xs font-medium"
        style={{ color: "var(--color-primary-700)" }}
      >
        <ChevronDown
          size={14}
          aria-hidden="true"
          className="transition-transform duration-200 group-open:rotate-180"
        />
        <span>Show files ({capability.files.length})</span>
      </summary>
      <ul
        className="mt-2 mb-0 p-0 list-none flex flex-col gap-1.5 rounded-xl px-3 py-2.5"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      >
        {capability.files.map((file) => (
          <li
            key={file.url}
            className="flex items-baseline justify-between gap-3 text-xs"
          >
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
            <span
              className="tabular-nums"
              style={{ color: "var(--text-tertiary)" }}
            >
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
