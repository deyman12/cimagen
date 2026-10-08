/**
 * The model-storage report behind `/storage-model` (QL-4, DEC-Q4-2).
 *
 * Two facts the page has to keep apart, because the product promised both:
 * which bytes the manifest *measures* (`modelAssets.ts`) and which bytes are
 * actually *on this device* (the Cache Storage vault). Only the second is a
 * user-visible state, and only the first is a number a consent dialog may quote.
 *
 * The vault is checkable; a `remote` file is not. The MediaPipe loader is fetched
 * by a `<script src>` the app does not own and the tesseract files are fetched
 * inside that worker's own scope, so a capability whose weights are all remote
 * gets the `unseeable` state rather than a claim — DEC-Q4-1's disclosure and
 * QL-5's "no integrity lies" both mean the page must be able to say *I cannot
 * tell* when that is the truth.
 */

import {
  buildModelFileIndex,
  CAPABILITY_TOOLS,
  MODEL_CAPABILITIES,
  disclosureFiles,
  expandFiles,
  getModelCapabilityIds,
  type ModelFileAsset,
} from "./modelAssets.js";
import { absoluteModelUrl } from "./modelGate.js";
import { listVaultEntries, type VaultEntry } from "./modelVault.js";

export type FilePresence = "stored" | "not-stored" | "unseeable";

export type CapabilityState =
  | "stored"
  | "partial"
  | "not-stored"
  | "unseeable";

export interface InventoryFile {
  url: string;
  label: string;
  bytes: number;
  kind: ModelFileAsset["kind"];
  presence: FilePresence;
}

export interface CapabilityReport {
  id: string;
  label: string;
  /** Tool routes that reach this capability (`CAPABILITY_TOOLS`). */
  tools: readonly string[];
  files: InventoryFile[];
  /** Everything this capability measures, minus the variant this device cannot run. */
  ownBytes: number;
  /** Bytes of it the vault holds. */
  storedBytes: number;
  /** Bytes the vault would have to fetch; `null` when the app cannot tell. */
  missingBytes: number | null;
  /**
   * Bytes a Download click on this row actually moves — this row's missing
   * files *plus* the ones a `requires` runtime contributes, minus anything
   * already on the device and anything this page cannot fetch itself.
   *
   * It is a separate number from `missingBytes` because the two answer
   * different questions and DEC-Q4-1 asks the second one at the button: the row
   * reports what *this model* weighs, the click may also pull the 11.8 MB
   * MediaPipe runtime that model needs. A button that quotes 225 KB and
   * transfers 11.7 MB is the disclosure bug this whole phase exists to prevent.
   */
  downloadBytes: number;
  state: CapabilityState;
}

export interface OrphanFile {
  url: string;
  bytes: number | null;
  storedAt: number | null;
}

export interface ModelInventory {
  capabilities: CapabilityReport[];
  /** Vault entries the current manifest no longer measures — an older build's bytes. */
  orphans: OrphanFile[];
  /** Everything the vault holds: a capability's files *plus* the older ones. */
  storedBytes: number;
  /** The orphan share of `storedBytes`, kept separate so the summary can explain itself. */
  orphanBytes: number;
  measuredBytes: number;
  /** False when `caches` is unavailable, so nothing can be reported or removed. */
  vaultSupported: boolean;
}

const EMPTY_INVENTORY: ModelInventory = {
  capabilities: [],
  orphans: [],
  storedBytes: 0,
  orphanBytes: 0,
  measuredBytes: 0,
  vaultSupported: false,
};

function stateOf(files: InventoryFile[]): CapabilityState {
  const checkable = files.filter((file) => file.presence !== "unseeable");
  if (checkable.length === 0) return "unseeable";
  const present = checkable.filter((file) => file.presence === "stored").length;
  if (present === 0) return "not-stored";
  return present === checkable.length ? "stored" : "partial";
}

async function reportCapability(
  id: string,
  stored: Set<string>,
): Promise<CapabilityReport> {
  const capability = MODEL_CAPABILITIES[id]!;
  const files = expandFiles(
    capability.files.filter((file) => !file.fallback),
  );

  const inventory: InventoryFile[] = files.map((file) => ({
    url: file.url,
    label: file.label,
    bytes: file.bytes,
    kind: file.kind,
    presence:
      file.storage === "vault"
        ? stored.has(absoluteModelUrl(file.url))
          ? "stored"
          : "not-stored"
        : "unseeable",
  }));

  const storedBytes = inventory
    .filter((file) => file.presence === "stored")
    .reduce((total, file) => total + file.bytes, 0);
  const missing = inventory.filter((file) => file.presence === "not-stored");
  const ownBytes = inventory.reduce((total, file) => total + file.bytes, 0);

  // What a Download click on this row would move. `disclosureFiles` is the set
  // the consent dialog discloses for the same id — it folds in `requires`, so a
  // tool's runtime comes with its weights — and `prewarm` stores only the
  // `vault` ones, so this de-dupes that set against the device and drops the
  // files this page cannot fetch itself.
  const fetched = new Map<string, ModelFileAsset>();
  for (const file of disclosureFiles([id])) {
    if (file.storage !== "vault") continue;
    if (stored.has(absoluteModelUrl(file.url))) continue;
    fetched.set(file.url, file);
  }
  const downloadBytes = [...fetched.values()].reduce(
    (total, file) => total + file.bytes,
    0,
  );

  return {
    id,
    label: capability.label,
    tools: CAPABILITY_TOOLS[id] || [],
    files: inventory,
    ownBytes,
    storedBytes,
    missingBytes:
      missing.length > 0
        ? missing.reduce((total, file) => total + file.bytes, 0)
        : null,
    downloadBytes,
    state: stateOf(inventory),
  };
}

/**
 * One pass over the vault and the manifest for the page. Reads Cache Storage and
 * `localStorage` only: it cannot cause a model request, which is the DEC-Q4-1
 * condition `/storage-model` is held to like every other route.
 */
export async function buildModelInventory(): Promise<ModelInventory> {
  if (typeof caches === "undefined" || caches === null) {
    return EMPTY_INVENTORY;
  }

  const entries: VaultEntry[] = await listVaultEntries();
  // One `vault.keys()` read for the whole report: `Cache.match` per manifest file
  // would open the cache once per file and resolve a relative key against
  // whatever page the reader happens to be on.
  const stored = new Set(entries.map((entry) => entry.url));

  const capabilities = await Promise.all(
    getModelCapabilityIds().map((id) => reportCapability(id, stored)),
  );

  const index = buildModelFileIndex();
  const known = new Set<string>();
  for (const url of index.keys()) {
    known.add(absoluteModelUrl(url));
  }

  const orphans: OrphanFile[] = entries
    .filter((entry) => !known.has(entry.url))
    .map((entry) => ({
      url: entry.url,
      bytes: entry.bytes,
      storedAt: entry.storedAt,
    }))
    .sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0));

  const orphanBytes = orphans.reduce(
    (total, orphan) => total + (orphan.bytes ?? 0),
    0,
  );

  return {
    capabilities,
    orphans,
    // The page's headline number answers "how much of my disk is this", and an
    // orphan answers that question whether or not a capability still claims it.
    // Leaving it out would make the summary disagree with the section the same
    // screen shows underneath it.
    storedBytes:
      capabilities.reduce((total, capability) => total + capability.storedBytes, 0) +
      orphanBytes,
    orphanBytes,
    measuredBytes: capabilities.reduce(
      (total, capability) => total + capability.ownBytes,
      0,
    ),
    vaultSupported: true,
  };
}

/** The plain-language state a row shows. Kept here so the wording has one owner. */
export const CAPABILITY_STATE_TEXT: Record<CapabilityState, string> = {
  stored: "On this device",
  partial: "Partly on this device",
  "not-stored": "Not downloaded",
  unseeable: "CimaGen cannot see these files",
};

/**
 * The `stored` row would over-claim for a capability that also contains a file
 * the app cannot reach — the MediaPipe WASM loader comes through a
 * `<script src>`, so every *checkable* file can be present while one measured
 * byte is still fetched by the browser, not by CimaGen. The state stays `stored`
 * (it is what the delete and download logic keys on); the sentence changes.
 */
export function capabilityStateText(report: CapabilityReport): string {
  if (
    report.state === "stored" &&
    report.files.some((file) => file.presence === "unseeable")
  ) {
    return "Everything CimaGen can see is on this device";
  }
  return CAPABILITY_STATE_TEXT[report.state];
}
