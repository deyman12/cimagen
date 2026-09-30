import { useSyncExternalStore } from "react";
import { getSnapshot, subscribe } from "../lib/liveAnnouncer.js";

/**
 * The app's single live region (D1). Mounted once in the shell; the region
 * must exist in the DOM *before* its text changes, which is why it lives here
 * rather than inside any transient overlay.
 */
export default function StatusAnnouncer() {
  const message = useSyncExternalStore(subscribe, getSnapshot);
  return (
    <div role="status" aria-live="polite" className="sr-only">
      {message}
    </div>
  );
}
