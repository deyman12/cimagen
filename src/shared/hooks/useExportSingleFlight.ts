import { useCallback, useMemo, useRef } from "react";
import { announce } from "../lib/liveAnnouncer.js";

/**
 * Synchronous re-entry guard for exports whose artifact is emitted
 * asynchronously (`await`, or a `canvas.toBlob` callback).
 *
 * A React state flag cannot reject a second click that arrives inside the same
 * task as the first: the commit that would render the control `disabled` only
 * happens after the click handler has already run, so a guard that reads state
 * sees `false` both times. A ref flips synchronously, so the second
 * `tryBegin` fails while the first export is still in flight.
 *
 * Keys are per in-flight operation, which lets each tool keep exactly the
 * exclusion its UI already advertises — a global "one export at a time" lock,
 * or the per-format flags of a multi-format button row — instead of silently
 * inheriting a different one.
 */

/** Key for a hook whose exports are mutually exclusive as a whole. */
export const EXPORT_ALL = "*";

export type ExportSingleFlight = {
  /** Claim `key`; false when that export is already running. */
  tryBegin: (key?: string) => boolean;
  /** Release `key`. Call from the handler's `finally` (or its async callback). */
  end: (key?: string) => void;
};

export default function useExportSingleFlight(): ExportSingleFlight {
  const inFlight = useRef<Set<string>>(new Set());

  const tryBegin = useCallback((key: string = EXPORT_ALL): boolean => {
    if (inFlight.current.has(key)) return false;
    inFlight.current.add(key);
    announce("Exporting...");
    return true;
  }, []);

  const end = useCallback((key: string = EXPORT_ALL): void => {
    inFlight.current.delete(key);
  }, []);

  return useMemo(() => ({ tryBegin, end }), [tryBegin, end]);
}
