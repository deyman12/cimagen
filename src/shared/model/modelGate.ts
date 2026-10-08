/**
 * The model-download gate (QL-2) — consent state, the fetch interceptor that
 * enforces it, and the preload that fills the vault once consent is given.
 *
 * Two layers, deliberately. Call sites *prime* a capability with
 * `requireModels([...])` so the dialog appears before any byte moves (and
 * before the MediaPipe fileset loader, which arrives by `<script src>` and is
 * therefore outside any interceptor). The patched `fetch` *enforces* consent for
 * model URLs, so a code path nobody thought to prime cannot download silently
 * either: it raises the same dialog and refuses on Cancel. That is what makes
 * "no silent model fetch may remain anywhere" a property of the app rather than
 * a review checklist.
 *
 * Consent is session-scoped and never persisted — a grant is not recorded on
 * disk, so an evicted or expired asset asks again through this same gate
 * instead of silently re-downloading (QL-5). A capability whose weights are all
 * present in the vault loads without a dialog, because no byte crosses the wire.
 */

import {
  buildModelFileIndex,
  buildModelUrlPrefixes,
  disclosureFiles,
  MODEL_CAPABILITIES,
  expandFiles,
  resolveCapabilities,
  weightsFiles,
  type ModelCapability,
  type ModelFileAsset,
} from "./modelAssets.ts";
import {
  matchModel,
  storeModel,
} from "./modelVault.ts";

/**
 * Attach failure eviction to a memoized model load.
 *
 * A promise cache that replays its rejection forever is a defect the consent
 * gate turns into a guarantee: Cancel *is* a rejection, so a feature that caches
 * the load must drop the entry when it fails or the next attempt would hand back
 * the same declined promise instead of asking again. This is the upscaler's
 * `purgeFailedScale` pattern (`createRealUpscalerModel.ts`) lifted to the shared
 * gate; it only evicts the entry it is the promise of, so a concurrent reload
 * wins.
 */
export function evictRejectedLoad<T>(
  cache: Map<string, Promise<T>>,
  key: string,
  promise: Promise<T>,
): Promise<T> {
  promise.catch(() => {
    if (cache.get(key) === promise) {
      cache.delete(key);
    }
  });
  return promise;
}

/** Thrown when the user presses Cancel, or a prewarm is cancelled. */
export class ModelDownloadDeclinedError extends Error {
  readonly capabilityIds: string[];

  constructor(capabilityIds: string[], message?: string) {
    super(
      message ||
        `Model download declined. ${capabilityIds
          .map((id) => MODEL_CAPABILITIES[id]?.label || id)
          .join(", ")} were not downloaded.`,
    );
    this.name = "ModelDownloadDeclinedError";
    this.capabilityIds = capabilityIds;
  }
}

export function isModelDownloadDeclined(error: unknown): boolean {
  return error instanceof ModelDownloadDeclinedError ||
    (error as { name?: string } | null)?.name === "ModelDownloadDeclinedError";
}

export interface ModelConsentFile {
  url: string;
  label: string;
  bytes: number;
  /** `false` when the app cannot store this file itself — it is still disclosed. */
  vaultable: boolean;
  /** The capability that declares this file, for grouping in the dialog. */
  capabilityId: string;
  /** Where the bytes come from when this one is not already on the device. */
  host: string;
}

export interface ModelConsentRequest {
  capabilities: ModelCapability[];
  files: ModelConsentFile[];
  totalBytes: number;
}

export type ModelGatePhase = "asking" | "downloading" | "ready";

export interface ModelGateSnapshot {
  request: ModelConsentRequest | null;
  phase: ModelGatePhase;
  doneFiles: number;
  totalFiles: number;
  currentLabel: string | null;
}

type Listener = () => void;

const sessionGrants = new Set<string>();

/**
 * Built lazily and keyed by absolute URL: `modelAssets.ts` spells same-origin
 * files root-relative (that is how the app requests them) while Cache Storage
 * reports them absolute, and the unit suite runs this module without a `window`
 * at all — so nothing here touches `location` until a browser asks.
 */
let fileIndexCache: Map<string, ModelFileAsset> | null = null;
let ownershipCache: Map<string, string[]> | null = null;

function fileIndex(): Map<string, ModelFileAsset> {
  if (!fileIndexCache) {
    fileIndexCache = new Map(
      [...buildModelFileIndex()].map(([url, file]) => [
        absoluteUrl(url),
        file,
      ]),
    );
  }
  return fileIndexCache;
}

function ownershipIndex(): Map<string, string[]> {
  if (!ownershipCache) {
    const owners = new Map<string, string[]>();
    for (const capability of Object.values(MODEL_CAPABILITIES)) {
      const group = [capability.id, ...(capability.requires || [])];
      for (const file of expandFiles(capability.files)) {
        const url = absoluteUrl(file.url);
        const existing = owners.get(url) || [];
        for (const id of group) {
          if (!existing.includes(id)) existing.push(id);
        }
        owners.set(url, existing);
      }
    }
    ownershipCache = owners;
  }
  return ownershipCache;
}

let snapshot: ModelGateSnapshot = {
  request: null,
  phase: "asking",
  doneFiles: 0,
  totalFiles: 0,
  currentLabel: null,
};
let pendingSettle:
  | { resolve: () => void; reject: (error: unknown) => void }
  | null = null;
let abortController: AbortController | null = null;
let pendingConsent: { promise: Promise<void>; ids: string[] } | null = null;
const listeners = new Set<Listener>();

/**
 * The honest beat between "the bytes are on the device" and the dialog going
 * away (Roadmap 05, Q5-3 finding 4). A download served from the browser's own
 * HTTP cache lands in milliseconds, so without a terminal `ready` frame the
 * whole asking→downloading→closed sequence flashes past and the user is left
 * with "Download → the modal vanished → the tool works" and no read of what
 * happened. `ready` is a confirmation of a fact that is already true — the
 * vault holds the files — so the dwell never over-claims a transfer. It is a
 * *cosmetic* beat: the calling tool is released the moment the bytes land, not
 * when the frame closes, so the dwell adds no latency to any downstream step and
 * cannot shift a later consent into the middle of an unrelated interaction.
 */
const READY_DWELL_MS = 900;
let readyTimer: ReturnType<typeof setTimeout> | null = null;

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getGateSnapshot(): ModelGateSnapshot {
  return snapshot;
}

export function subscribeGate(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function toConsentFile(file: ModelFileAsset): ModelConsentFile {
  const url = absoluteUrl(file.url);
  let host = url;
  try {
    host = new URL(url).host;
  } catch {
    // A relative URL in a plain-Node test run has no host to name.
  }
  return {
    url,
    label: file.label,
    bytes: file.bytes,
    host,
    capabilityId: ownershipIndex().get(url)?.[0] || "",
    vaultable: file.storage === "vault",
  };
}

function absoluteUrl(url: string): string {
  const base =
    typeof window !== "undefined" && window.location?.href
      ? window.location.href
      : "http://localhost/";
  try {
    return new URL(url, base).href;
  } catch {
    return url;
  }
}

let prefixCache: string[] | null = null;

function modelPrefixes(): string[] {
  if (!prefixCache) {
    prefixCache = buildModelUrlPrefixes().map(absoluteUrl);
  }
  return prefixCache;
}

export function isModelUrl(url: string): boolean {
  const absolute = absoluteUrl(url);
  return modelPrefixes().some(
    (prefix) => absolute === prefix || absolute.startsWith(prefix),
  );
}

/** True when this session already carries consent for every listed capability. */
export function hasModelConsent(capabilityIds: string[]): boolean {
  return capabilityIds.every((id) => sessionGrants.has(id));
}

/**
 * The files a dialog would have to disclose for these capabilities: everything
 * measured and non-fallback that the vault does not already hold. An empty list
 * means the capability loads without touching the network.
 */
export async function missingModelFiles(
  capabilityIds: string[],
  options: { alsoInclude?: string[] } = {},
): Promise<ModelFileAsset[]> {
  const extras = expandFiles(
    resolveCapabilities(capabilityIds)
      .flatMap((capability) => capability.files)
      .filter((file) =>
        options.alsoInclude?.includes(absoluteUrl(file.url)) === true,
      ),
  );

  const candidates = [...disclosureFiles(capabilityIds), ...extras];
  const missing: ModelFileAsset[] = [];
  for (const file of candidates) {
    if (file.storage === "vault" && (await matchModel(file.url))) {
      continue;
    }
    if (!missing.some((seen) => seen.url === file.url)) {
      missing.push(file);
    }
  }
  return missing;
}

/** Bytes a capability still needs, for inline "not downloaded yet" copy. */
export async function missingModelBytes(capabilityIds: string[]): Promise<number> {
  const files = await missingModelFiles(capabilityIds);
  return files.reduce((total, file) => total + file.bytes, 0);
}

function openRequest(capabilityIds: string[], files: ModelFileAsset[]): void {
  const capabilities = resolveCapabilities(capabilityIds);
  snapshot = {
    request: {
      capabilities,
      files: files.map(toConsentFile),
      totalBytes: files.reduce((total, file) => total + file.bytes, 0),
    },
    phase: "asking",
    doneFiles: 0,
    totalFiles: files.filter((file) => file.storage === "vault").length,
    currentLabel: null,
  };
  emit();
}

async function awaitConsent(
  capabilityIds: string[],
  files: ModelFileAsset[],
): Promise<void> {
  const current = pendingConsent;
  if (current) {
    // Two tools reached the gate at once. Callers whose capabilities the open
    // dialog already discloses join it; a wider set re-opens the same dialog
    // with the union, so one prompt answers both and neither promise hangs.
    if (capabilityIds.every((id) => current.ids.includes(id))) {
      return current.promise;
    }
    const mergedIds = [...new Set([...current.ids, ...capabilityIds])];
    current.ids = mergedIds;
    const merged = await missingModelFiles(mergedIds);
    openRequest(mergedIds, merged.length > 0 ? merged : files);
    return current.promise;
  }

  openRequest(capabilityIds, files);
  const promise = new Promise<void>((resolve, reject) => {
    pendingSettle = { resolve, reject };
  });
  pendingConsent = { promise, ids: [...capabilityIds] };
  return promise;
}

async function prewarm(files: ModelFileAsset[], signal: AbortSignal): Promise<void> {
  const vaultable = files.filter((file) => file.storage === "vault");
  let done = 0;

  for (const file of vaultable) {
    snapshot = { ...snapshot, currentLabel: file.label };
    emit();
    let response: Response;
    try {
      response = await nativeFetch(file.url, { signal });
    } catch (fetchError) {
      if (signal.aborted) {
        throw new ModelDownloadDeclinedError(
          capabilityIdsOf(snapshot.request),
          "Download cancelled.",
        );
      }
      // A request that never got an answer is a different failure from a server
      // that answered badly, and `TypeError: Failed to fetch` describes neither in
      // the user's terms. Naming the file keeps the copy true to what was asked
      // for; naming the remedy keeps it actionable (QL-5: no integrity lies).
      throw new Error(
        `Could not download ${file.label}. The network request did not complete — ` +
          "check your connection and try again.",
        { cause: fetchError },
      );
    }
    if (!response.ok) {
      throw new Error(
        `Could not download ${file.label} (HTTP ${response.status}).`,
      );
    }
    await storeModel(file.url, response);
    done += 1;
    snapshot = { ...snapshot, doneFiles: done };
    emit();
    if (signal.aborted) {
      throw new ModelDownloadDeclinedError(
        capabilityIdsOf(snapshot.request),
        "Download cancelled.",
      );
    }
  }
}

function capabilityIdsOf(request: ModelConsentRequest | null): string[] {
  return request?.capabilities.map((capability) => capability.id) || [];
}

/**
 * The single entry point a call site uses before it needs a model. Resolves
 * when the bytes are either already on the device or downloaded with explicit
 * consent; rejects with `ModelDownloadDeclinedError` on Cancel.
 */
export async function requireModels(capabilityIds: string[]): Promise<void> {
  if (capabilityIds.length === 0) return;

  if (hasModelConsent(capabilityIds)) {
    return;
  }

  const weights = weightsFiles(capabilityIds);
  const weightsAllVaulted =
    weights.length > 0 &&
    weights.every((file) => file.storage === "vault") &&
    (await Promise.all(weights.map((file) => matchModel(file.url)))).every(
      Boolean,
    );
  if (weightsAllVaulted) {
    return;
  }

  const missing = await missingModelFiles(capabilityIds);
  if (missing.length === 0) {
    return;
  }

  await awaitConsent(capabilityIds, missing);
  for (const id of capabilityIds) {
    sessionGrants.add(id);
  }
}

/**
 * The `/storage-model` download path (QL-4). DEC-Q4-1 asks for identity, size and
 * an explicit Download before a byte moves; on that page the row already states
 * the model and its measured size, and the button carries the byte count, so the
 * click *is* the confirmation and a second prompt would only train the user to
 * dismiss dialogs. That reasoning holds only while the button quotes
 * `missingModelFiles` — the same set this function prewarms, `requires` runtimes
 * included. A button naming the row's own weights while this call moved the
 * runtime too would be an un-disclosed download with a confirmation dialog
 * deleted, so `CapabilityReport.downloadBytes` and
 * `tests/tools/storage-model.spec.ts` hold the label to the wire.
 *
 * The bytes still move through the same prewarm and vault the dialog uses, and
 * the progress surface is the same one.
 *
 * It is deliberately not a consent grant: `sessionGrants` is written only after
 * the files land, exactly as `requireModels` does it, so a tool that asks while
 * this is in flight still sees the download rather than a promise.
 */
export async function downloadModelsNow(capabilityIds: string[]): Promise<void> {
  if (capabilityIds.length === 0) return;

  const missing = await missingModelFiles(capabilityIds);
  if (missing.length === 0) return;

  // One download in flight, one answer. Without this the click would join (and
  // settle) whatever consent another tool had already asked for.
  if (pendingConsent) {
    throw new Error(
      "Another model download is already in progress. Wait for it to finish.",
    );
  }

  // `awaitConsent` opens the request synchronously on this path, so the approval
  // below settles the promise it returns instead of racing an empty snapshot.
  const consent = awaitConsent(capabilityIds, missing);
  approveModels();
  await consent;
  for (const id of capabilityIds) {
    sessionGrants.add(id);
  }
}

/** The vault key for a URL as the manifest spells it — absolute, like Cache Storage reports it. */
export function absoluteModelUrl(url: string): string {
  return absoluteUrl(url);
}

/** Consent for one URL, used by the interceptor for paths nobody primed. */
async function requireUrlConsent(url: string): Promise<void> {
  const owners = ownershipIndex().get(url) || [];
  if (owners.length === 0 || hasModelConsent(owners)) {
    return;
  }

  const missing = await missingModelFiles(owners, {
    alsoInclude: fileIndex().has(url) ? [url] : [],
  });
  if (missing.length === 0) {
    return;
  }
  await awaitConsent(owners, missing);
  for (const id of owners) {
    sessionGrants.add(id);
  }
}

export function approveModels(): void {
  if (!pendingSettle || !snapshot.request || !pendingConsent) return;
  const settle = pendingSettle;
  const request = snapshot.request;
  const controller = new AbortController();
  abortController = controller;
  snapshot = { ...snapshot, phase: "downloading" };
  emit();

  void prewarm(
    request.files
      .filter((file) => file.vaultable)
      .map((file) => fileIndex().get(file.url) || null)
      .filter((file): file is ModelFileAsset => file !== null),
    controller.signal,
  ).then(
    () => {
      // The bytes are on the device. Release the calling tool *now* — the ready
      // frame is a confirmation the user reads, not a lock the tool waits
      // behind. Resolving at the same instant the download closed before the
      // dwell existed keeps every downstream step (a second capability's own
      // dialog, a preview render) on the timing it had without the beat, so the
      // dwell cannot shift a later consent into an unrelated interaction. The
      // pending consent is cleared here rather than at close so a second
      // capability that reaches the gate during the dwell opens its own dialog
      // instead of joining a promise that has already resolved.
      const landed = snapshot.request;
      abortController = null;
      pendingSettle = null;
      pendingConsent = null;
      snapshot = { ...snapshot, phase: "ready", currentLabel: null };
      emit();
      settle.resolve();
      readyTimer = setTimeout(() => {
        readyTimer = null;
        // Close only this dialog's own ready frame. If a newer capability took
        // the surface during the dwell, that dialog owns the snapshot now.
        if (snapshot.phase === "ready" && snapshot.request === landed) {
          snapshot = emptySnapshot();
          emit();
        }
      }, READY_DWELL_MS);
    },
    (error: unknown) => {
      closeRequest();
      settle.reject(
        controller.signal.aborted
          ? new ModelDownloadDeclinedError(capabilityIdsOf(request))
          : error,
      );
    },
  );
}

export function cancelModels(): void {
  // Like `approveModels`, a no-op when no dialog is open: the snapshot is the
  // value `useSyncExternalStore` compares, so a stray click must not hand out a
  // fresh object and re-render the whole app.
  if (!pendingSettle) return;
  // A download that has already landed is not cancellable — rejecting here
  // would tell the calling tool the bytes are absent when they are on the
  // device. `ready` is the confirmation, not another chance to decline.
  if (snapshot.phase === "ready") return;
  abortController?.abort();
  const settle = pendingSettle;
  const capabilityIds = capabilityIdsOf(snapshot.request);
  closeRequest();
  settle?.reject(new ModelDownloadDeclinedError(capabilityIds));
}

function closeRequest(): void {
  if (readyTimer !== null) {
    clearTimeout(readyTimer);
    readyTimer = null;
  }
  abortController = null;
  pendingSettle = null;
  pendingConsent = null;
  snapshot = emptySnapshot();
  emit();
}

function emptySnapshot(): ModelGateSnapshot {
  return {
    request: null,
    phase: "asking",
    doneFiles: 0,
    totalFiles: 0,
    currentLabel: null,
  };
}

type FetchFn = typeof fetch;
type FetchInput = Parameters<FetchFn>[0];

let nativeFetch: FetchFn = (input, init) => globalThis.fetch(input, init);
let installed = false;

function readUrl(input: FetchInput): string | null {
  if (typeof input === "string") return absoluteUrl(input);
  if (input instanceof URL) return input.href;
  if (typeof Request !== "undefined" && input instanceof Request) {
    return absoluteUrl(input.url);
  }
  return null;
}

function usesGet(input: FetchInput, init?: RequestInit): boolean {
  const method =
    init?.method ||
    (typeof Request !== "undefined" && input instanceof Request
      ? input.method
      : "GET") ||
    "GET";
  return method.toUpperCase() === "GET";
}

function requestsRange(init?: RequestInit): boolean {
  if (!init?.headers) return false;
  return new Headers(init.headers).has("range");
}

async function gatedFetch(
  input: FetchInput,
  init?: RequestInit,
): Promise<Response> {
  const url = readUrl(input);
  if (!url || !isModelUrl(url) || !usesGet(input, init) || requestsRange(init)) {
    return nativeFetch(input, init);
  }

  const stored = await matchModel(url);
  if (stored) {
    return stored;
  }

  await requireUrlConsent(url);
  const response = await nativeFetch(url, {
    ...init,
    // The vaulted copy is already a GET body; replaying the caller's non-GET
    // parts here would only differ for a request this gate deliberately passes
    // through above.
    method: "GET",
  });
  if (response.ok) {
    await storeModel(url, response);
  }
  return response;
}

/**
 * Patch `globalThis.fetch` once. Idempotent, and a no-op where `fetch` is
 * missing (a plain Node run of the unit suite never installs it).
 */
export function installModelFetchGate(): void {
  if (installed || typeof globalThis.fetch !== "function") {
    return;
  }
  nativeFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = gatedFetch as FetchFn;
  installed = true;
}

/** Test/diagnostic seam: the gate is the only thing that patches fetch. */
export function isModelFetchGateInstalled(): boolean {
  return installed;
}

/**
 * Test/diagnostic seam: drop any in-flight gate state, including a pending
 * `ready` frame, so one scenario cannot leak its auto-close timer into the next.
 * It deliberately leaves `sessionGrants` and the vault alone — the suite isolates
 * scenarios by capability id and by stored bytes, exactly as before; this only
 * clears the transient dialog state that the ready dwell now spans.
 */
export function __resetModelGateForTests(): void {
  if (readyTimer !== null) {
    clearTimeout(readyTimer);
    readyTimer = null;
  }
  abortController = null;
  pendingSettle = null;
  pendingConsent = null;
  snapshot = emptySnapshot();
  emit();
}
