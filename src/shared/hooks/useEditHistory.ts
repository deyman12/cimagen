import { useCallback, useEffect, useState } from "react";
import {
  MAX_HISTORY_ENTRIES,
  historyStorageKey,
  type EditHistory,
  type HistoryEntry,
} from "./historyTypes.js";

export function useEditHistory<S = unknown>(toolId: string): EditHistory<S> {
  const [history, setHistory] = useState<HistoryEntry<S>[]>([]);

  // Load history from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(historyStorageKey(toolId));
      if (stored) {
        // NOTE: JSON round-trip is unverified at runtime, exactly like the
        // legacy JS; the cast only names the documented HistoryEntry shape.
        setHistory(JSON.parse(stored) as HistoryEntry<S>[]);
      }
    } catch {
      // ignore
    }
  }, [toolId]);

  // Save a new entry
  const saveEntry = useCallback(
    (state: S, previewDataUrl: string | null = null): void => {
      setHistory((prev) => {
        const entry: HistoryEntry<S> = {
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          timestamp: Date.now(),
          state,
          preview: previewDataUrl,
        };
        const next = [entry, ...prev].slice(0, MAX_HISTORY_ENTRIES);

        try {
          localStorage.setItem(historyStorageKey(toolId), JSON.stringify(next));
        } catch {
          // storage full, try removing oldest
          const trimmed = next.slice(0, 5);
          try {
            localStorage.setItem(
              historyStorageKey(toolId),
              JSON.stringify(trimmed),
            );
          } catch {
            // give up
          }
        }

        return next;
      });
    },
    [toolId],
  );

  // Delete an entry
  const deleteEntry = useCallback(
    (entryId: string): void => {
      setHistory((prev) => {
        const next = prev.filter((e) => e.id !== entryId);
        try {
          localStorage.setItem(historyStorageKey(toolId), JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [toolId],
  );

  // Clear all history
  const clearHistory = useCallback((): void => {
    setHistory([]);
    try {
      localStorage.removeItem(historyStorageKey(toolId));
    } catch {
      // ignore
    }
  }, [toolId]);

  return { history, saveEntry, deleteEntry, clearHistory };
}
