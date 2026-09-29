/**
 * Edit-history contracts — evidence: src/hooks/useEditHistory.js.
 * Current localStorage key format is `imggen_history_${toolId}` (line 6). The
 * `cimagen:` rename discussed in audits/typescript/02 would break existing user
 * history, so any future key change must migrate-on-read; the key helper itself is
 * an S-refactor decision, not frozen here.
 */

/** Cap enforced by useEditHistory (MAX_HISTORY = 20). */
export const MAX_HISTORY_ENTRIES = 20;

/**
 * One persisted entry. `state` is feature-owned payload; the hook treats it as
 * opaque (JSON round-trip only), hence the generic parameter with `unknown` at
 * untyped call sites.
 */
export type HistoryEntry<S = unknown> = {
  /** Date.now().toString(36) + random suffix (useEditHistory.js:29). */
  id: string;
  timestamp: number;
  state: S;
  /** Data URL preview or null. */
  preview: string | null;
};

/** Current storage key — mirrors getStorageKey() in useEditHistory.js:5-7. */
export function historyStorageKey(toolId: string): string {
  return `imggen_history_${toolId}`;
}

/** Public return shape of useEditHistory (line 83). */
export type EditHistory<S = unknown> = {
  history: HistoryEntry<S>[];
  saveEntry: (state: S, previewDataUrl?: string | null) => void;
  deleteEntry: (entryId: string) => void;
  clearHistory: () => void;
  /**
   * Non-null when the list could not be written to localStorage. The in-memory
   * entries still work; they simply will not survive a reload (B8-1).
   */
  storageWarning: string | null;
};
