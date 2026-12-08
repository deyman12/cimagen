/**
 * Cache Storage vault for model bytes (QL-3).
 *
 * `caches.open` works without a service worker, which is what makes a model
 * vault possible in this app at all: no SW, no backend. Cache Storage is
 * per-origin and evictable, so nothing here treats it as durable — every read
 * path goes through `matchModel`, which falls back to the network, and the size
 * ledger below is a *display* aid written alongside the real bytes, never the
 * thing that decides whether a fetch happens (QL-5).
 */

const VAULT_NAME = "cimagen-models-v1";
const LEDGER_KEY = "cimagen-model-vault-v1";

/** One stored model file, as `/storage-model` reports it. */
export interface VaultEntry {
  url: string;
  /** `null` when neither the response headers nor the ledger know the size. */
  bytes: number | null;
  storedAt: number | null;
}

interface LedgerRecord {
  bytes: number;
  storedAt: number;
}

type Ledger = Record<string, LedgerRecord>;

let vaultPromise: Promise<Cache | null> | null = null;

export function isVaultSupported(): boolean {
  return typeof caches !== "undefined" && caches !== null;
}

export function openModelVault(): Promise<Cache | null> {
  if (!isVaultSupported()) {
    return Promise.resolve(null);
  }
  if (!vaultPromise) {
    vaultPromise = caches
      .open(VAULT_NAME)
      .catch(() => null);
  }
  return vaultPromise;
}

function readLedger(): Ledger {
  try {
    const raw = window.localStorage.getItem(LEDGER_KEY);
    return raw ? (JSON.parse(raw) as Ledger) : {};
  } catch {
    // A quota- or parse-failure here only costs the size column.
    return {};
  }
}

function writeLedger(url: string, bytes: number): void {
  try {
    const ledger = readLedger();
    ledger[url] = { bytes, storedAt: Date.now() };
    window.localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger));
  } catch {
    // Display metadata; the vault itself already holds the bytes.
  }
}

function dropLedger(url: string): void {
  try {
    const ledger = readLedger();
    delete ledger[url];
    window.localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger));
  } catch {
    // See writeLedger.
  }
}

export async function matchModel(url: string): Promise<Response | null> {
  const vault = await openModelVault();
  if (!vault) return null;
  try {
    return (await vault.match(url)) ?? null;
  } catch {
    return null;
  }
}

export async function hasModel(url: string): Promise<boolean> {
  return (await matchModel(url)) !== null;
}

/**
 * Store a successful response. The caller keeps the live body: this puts the
 * clone, so a vault write can never consume the bytes the model needs.
 */
export async function storeModel(
  url: string,
  response: Response,
): Promise<boolean> {
  if (!response.ok) return false;
  const vault = await openModelVault();
  if (!vault) return false;
  try {
    await vault.put(url, response.clone());
    const headerBytes = Number(response.headers.get("content-length"));
    // No Content-Length means the size is unknown, not zero: leave the
    // ledger without an entry, so listVaultEntries reports null (unknown)
    // instead of a measured-looking 0.
    if (Number.isFinite(headerBytes) && headerBytes > 0) {
      writeLedger(url, headerBytes);
    }
    return true;
  } catch {
    // Quota or an opaque response: serve this one from the network and say so
    // in `/storage-model` rather than failing the download.
    return false;
  }
}

export async function deleteModel(url: string): Promise<boolean> {
  const vault = await openModelVault();
  dropLedger(url);
  if (!vault) return false;
  try {
    return await vault.delete(url);
  } catch {
    return false;
  }
}

export async function listVaultEntries(): Promise<VaultEntry[]> {
  const vault = await openModelVault();
  if (!vault) return [];

  let entries: readonly Request[];
  try {
    entries = await vault.keys();
  } catch {
    return [];
  }

  const ledger = readLedger();
  return entries.map((entry) => {
    const url = entry.url;
    const headerBytes = Number(entry.headers.get("content-length"));
    const record = ledger[url];
    return {
      url,
      bytes: Number.isFinite(headerBytes) && headerBytes > 0
        ? headerBytes
        : (record?.bytes ?? null),
      storedAt: record?.storedAt ?? null,
    };
  });
}

/**
 * Ask the browser to keep these bytes (Safari caps unpersisted storage at about
 * a week of silence). Opt-in and best-effort: a `false` here is a fact about the
 * browser, not an error, and the UI must not claim durability it did not get.
 */
export async function requestVaultPersistence(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function isVaultPersisted(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persisted) {
    return false;
  }
  try {
    return await navigator.storage.persisted();
  } catch {
    return false;
  }
}
