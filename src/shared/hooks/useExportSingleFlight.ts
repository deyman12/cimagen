import { useCallback, useMemo, useRef } from "react";
import { announce, retireIfCurrent } from "../lib/liveAnnouncer.js";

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
 *
 * The live-region sentence is the other half of the contract: `tryBegin` opens
 * "Exporting..." and `end` closes it. That sentence promises a file, and a run
 * that ends without handing one over has broken the promise — the failure
 * reports itself through the feature's `role="alert"` banner, so the polite
 * region owes nothing more than the withdrawal. (PG-37 measured four routes
 * stranded on the start sentence.) A caller cannot be trusted to keep that
 * ordering, which is why both halves live here.
 */

/** Key for a hook whose exports are mutually exclusive as a whole. */
export const EXPORT_ALL = "*";

export type ExportSingleFlight = {
  /** Claim `key`; false when that export is already running. */
  tryBegin: (key?: string) => boolean;
  /** Release `key` as the handler's last act. Call from its `finally` (or its
   * async callback) — the handover sentence must be said before the release. */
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
    // A successful export has already replaced the sentence with
    // `Download started: …`, so this retires nothing on that path. The size
    // check is what keeps a second format still encoding from being spoken for
    // by a silence.
    if (inFlight.current.size === 0) retireIfCurrent("Exporting...");
  }, []);

  return useMemo(() => ({ tryBegin, end }), [tryBegin, end]);
}
