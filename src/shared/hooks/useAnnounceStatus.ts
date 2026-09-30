import { useEffect } from "react";
import { announce } from "../lib/liveAnnouncer.js";

/**
 * Announces `message` whenever `active` is (or becomes) true — the edge-triggered
 * form for a tool's own busy flag, so previews inherit announcements the same
 * way exports do from the shared funnels.
 */
export default function useAnnounceStatus(
  active: boolean,
  message: string,
): void {
  useEffect(() => {
    if (active) announce(message);
  }, [active, message]);
}
