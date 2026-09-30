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

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot(): string {
  return snapshot;
}
