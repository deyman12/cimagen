import { useEffect, useRef } from "react";
import { announce } from "../lib/liveAnnouncer.js";

/**
 * Announces the *whole* life of a tool's busy flag — the start and the end —
 * so the live region never strands "Processing..." after the job is over
 * (PG-23/EV-157: 26 call sites said the start sentence and none said the end).
 *
 * Two jobs happen here, and the second is why this hook rather than a plain
 * `if (active) announce(...)` at every site:
 *
 * - **Terminal sentence.** `doneMessage` is spoken once the flag has been down
 *   for `SETTLE_MS`. A preview flag that rises and falls on every slider nudge
 *   is not one job, and the user does not need to hear about each cycle.
 * - **Coalescing.** Measured before this change: 12 slider nudges on
 *   `/image-to-line-art` produced 12 live-region mutations (EV-159). Adding a
 *   completion sentence without collapsing the burst would have made that 24.
 *   The flag's *falling* edge only opens a settle window — the episode stays
 *   open until it actually closes, so the next rise cancels the closer instead
 *   of starting a second "Processing...".
 *
 * The feature supplies the busy flag and the start sentence; the terminal
 * sentence is this owner's, which is what keeps 26 tools saying it the same way.
 */

/** How long the flag must stay down before the job counts as finished. */
const SETTLE_MS = 600;

const DEFAULT_DONE_MESSAGE = "Processing complete.";

export default function useAnnounceStatus(
  active: boolean,
  message: string,
  doneMessage: string = DEFAULT_DONE_MESSAGE,
): void {
  const started = useRef(false);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (pending.current !== null) {
      clearTimeout(pending.current);
      pending.current = null;
    }

    if (active) {
      if (!started.current) {
        started.current = true;
        announce(message);
      }
      return;
    }

    if (!started.current) return;
    pending.current = setTimeout(() => {
      pending.current = null;
      started.current = false;
      announce(doneMessage);
    }, SETTLE_MS);
  }, [active, message, doneMessage]);

  useEffect(() => {
    return () => {
      if (pending.current !== null) clearTimeout(pending.current);
      pending.current = null;
    };
  }, []);
}
