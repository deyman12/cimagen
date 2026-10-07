/**
 * App-level live-region store (D1). `StatusAnnouncer` renders the single
 * persistent `role="status"` region; producers call `announce` from anywhere —
 * hooks, export funnels — without prop plumbing.
 *
 * A live region only re-announces when its text *changes*, so an identical
 * consecutive message (e.g. "Processing..." twice) alternates a zero-width
 * suffix to force a real mutation.
 */

type Listener = () => void;

let last: string | null = null;
let repeats = 0;
let snapshot = "";
const listeners = new Set<Listener>();

export function announce(message: string): void {
  if (message === last) {
    repeats += 1;
  } else {
    last = message;
    repeats = 0;
  }
  snapshot = repeats % 2 === 0 ? message : `${message}\u200B`;
  for (const listener of listeners) listener();
}

/**
 * Retire `message` when it is still the newest sentence, and only then.
 *
 * A live-region sentence is a promise kept only while it is current: an export
 * that ends without handing anything over has left "Exporting..." describing an
 * operation that is over, and a stale promise is worse than silence because the
 * user waits for a file that will not arrive. Anything the region has said
 * since — including this store's own zero-width repeats of a later message — is
 * not ours to erase, so the comparison is against the sentence as authored, not
 * against the rendered snapshot. Returns whether the region was retired.
 */
export function retireIfCurrent(message: string): boolean {
  if (last !== message) return false;
  last = null;
  repeats = 0;
  snapshot = "";
  for (const listener of listeners) listener();
  return true;
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot(): string {
  return snapshot;
}
