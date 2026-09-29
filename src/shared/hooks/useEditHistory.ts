import { useCallback, useEffect, useRef, useState } from "react";
import {
  MAX_HISTORY_ENTRIES,
  historyStorageKey,
  type EditHistory,
  type HistoryEntry,
} from "./historyTypes.js";

/** Surfaced when the list cannot be written to localStorage at all (B8-1). */
const STORAGE_FAILURE_MESSAGE =
  "Edit history could not be saved in this browser. Entries stay available until you close the tab.";

export function useEditHistory<S = unknown>(toolId: string): EditHistory<S> {
  const [history, setHistory] = useState<HistoryEntry<S>[]>([]);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  // Mirror of the committed list. Holding it here lets save/delete/clear build
  // their next value synchronously, instead of inside a `setHistory` updater —
  // which is where the original hook wrote to localStorage as a side effect.
  const historyRef = useRef<HistoryEntry<S>[]>([]);

  // Load history from localStorage on mount
  useEffect(() => {
    historyRef.current = [];
    setHistory([]);
    setStorageWarning(null);
    try {
      const stored = localStorage.getItem(historyStorageKey(toolId));
      if (stored) {
        // NOTE: JSON round-trip is unverified at runtime, exactly like the
        // legacy JS; the cast only names the documented HistoryEntry shape.
        const parsed = JSON.parse(stored) as HistoryEntry<S>[];
        historyRef.current = parsed;
        setHistory(parsed);
      }
    } catch {
      // ignore
    }
  }, [toolId]);

  const persist = useCallback(
    (next: HistoryEntry<S>[]): void => {
      const key = historyStorageKey(toolId);

      try {
        localStorage.setItem(key, JSON.stringify(next));
        setStorageWarning(null);
        return;
      } catch {
        // storage full, try removing oldest
      }

      const trimmed = next.slice(0, 5);
      try {
        localStorage.setItem(key, JSON.stringify(trimmed));
        setStorageWarning(null);
      } catch {
        // B8-1: the entry is still usable in memory but will not survive a
        // reload, so the panel is told instead of the caller returning silently.
        setStorageWarning(STORAGE_FAILURE_MESSAGE);
      }
    },
    [toolId],
  );

  // Save a new entry
  const saveEntry = useCallback(
    (state: S, previewDataUrl: string | null = null): void => {
      const entry: HistoryEntry<S> = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        timestamp: Date.now(),
        state,
        preview: previewDataUrl,
      };
      const next = [entry, ...historyRef.current].slice(
        0,
        MAX_HISTORY_ENTRIES,
      );
      historyRef.current = next;
      setHistory(next);
      persist(next);
    },
    [persist],
  );

  // Delete an entry
  const deleteEntry = useCallback(
    (entryId: string): void => {
      const next = historyRef.current.filter((e) => e.id !== entryId);
      historyRef.current = next;
      setHistory(next);
      persist(next);
    },
    [persist],
  );

  // Clear all history
  const clearHistory = useCallback((): void => {
    historyRef.current = [];
    setHistory([]);
    try {
      localStorage.removeItem(historyStorageKey(toolId));
      setStorageWarning(null);
    } catch {
      setStorageWarning(STORAGE_FAILURE_MESSAGE);
    }
  }, [toolId]);

  return { history, saveEntry, deleteEntry, clearHistory, storageWarning };
}
