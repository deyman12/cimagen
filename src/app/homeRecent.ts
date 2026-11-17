/**
 * Recently used / pinned tools for the homepage quick-access strip.
 *
 * Storage keeps the strip a function of state, not of the component tree: the
 * list survives a reload the same way the shuffle preference does
 * (`homeShuffle.ts`). Two rules matter:
 * - recency is an order, so a tool moves to the front and is stored once;
 * - pinning is independent of recency, so unpinning a tool does not resurrect a
 *   stale "recent" position it never earned.
 *
 * The merge functions are pure and exported so the ordering rules have a unit
 * test that does not need a DOM (`tests/unit/home-recent.test.ts`).
 */

const STORAGE_KEY = "home-recent-tools";

/**
 * The strip is three chips wide, so it stores three entries per list: a fourth
 * recent could never be shown, and a fourth pin would silently evict one you
 * cannot see. Pins come first, so a full pin list leaves no room for recents.
 */
export const QUICK_ACCESS_LIMIT = 3;
export const MAX_RECENT = QUICK_ACCESS_LIMIT;
export const MAX_PINNED = QUICK_ACCESS_LIMIT;

export interface RecentToolState {
  /** Most recently opened first. */
  recent: string[];
  /** Pinned tool ids, most recently pinned first. */
  pinned: string[];
}

export const EMPTY_RECENT: RecentToolState = { recent: [], pinned: [] };

/** Only ids the catalogue could own: no whitespace, no paths, no queries. */
const isToolId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z0-9-]+$/.test(value);

function sanitize(value: unknown, limit?: number): string[] {
  if (!Array.isArray(value)) return [];
  const ids = value.filter(isToolId);
  const unique = [...new Set(ids)];
  return limit === undefined ? unique : unique.slice(0, limit);
}

/** A tool was opened: put it first, keep at most `MAX_RECENT` ids. */
export function mergeRecent(
  state: RecentToolState,
  id: string,
): RecentToolState {
  if (!isToolId(id)) return state;
  return {
    recent: [id, ...state.recent.filter((entry) => entry !== id)].slice(
      0,
      MAX_RECENT,
    ),
    pinned: state.pinned,
  };
}

/** Pin or unpin; no-op for an id the catalogue could not own. */
export function mergePinned(
  state: RecentToolState,
  id: string,
): RecentToolState {
  if (!isToolId(id)) return state;
  return {
    recent: state.recent,
    pinned: state.pinned.includes(id)
      ? state.pinned.filter((entry) => entry !== id)
      : [id, ...state.pinned].slice(0, MAX_PINNED),
  };
}

export function readRecentTools(): RecentToolState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return EMPTY_RECENT;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return EMPTY_RECENT;
    const record = parsed as { recent?: unknown; pinned?: unknown };
    return {
      recent: sanitize(record.recent, MAX_RECENT),
      pinned: sanitize(record.pinned, MAX_PINNED),
    };
  } catch {
    // Corrupt or unavailable storage: an empty strip is the honest fallback.
    return EMPTY_RECENT;
  }
}

export function writeRecentTools(state: RecentToolState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

/** Read-modify-write for the two events the page records. */
export function recordRecentTool(id: string): RecentToolState {
  const next = mergeRecent(readRecentTools(), id);
  writeRecentTools(next);
  return next;
}

export function togglePinnedTool(id: string): RecentToolState {
  const next = mergePinned(readRecentTools(), id);
  writeRecentTools(next);
  return next;
}
