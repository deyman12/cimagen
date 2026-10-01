import { Loader2 } from "lucide-react";

type ExportProgress = {
  /** Stage line from the pipeline's own `onStatus` stream. */
  message: string;
  /** Measured inference percentage, or `null` while the stage is unmeasurable. */
  percent: number | null;
  elapsedLabel: string;
};

/**
 * The upscaler's export-progress surface (A8-C5).
 *
 * Two states, and which one renders is decided by the data rather than by
 * looks: a measured inference percentage gets a determinate bar, while
 * everything the pipeline cannot measure — model load, patch warmup, the long
 * post-processing tail — gets the spinner the app already uses and no bar at
 * all. An indeterminate bar of invented length reads as progress to someone
 * watching for a number, which is the failure this item exists to avoid.
 *
 * Nothing here is a live region: the stage name is announced through the app's
 * single `StatusAnnouncer` (D1) once per stage change, so a screen-reader user
 * hears "Upscaling", not a count of forty percentage ticks. The visible text
 * stays in the accessibility tree as ordinary content for anyone who
 * navigates to the card.
 */
export default function UpscalerExportProgress({
  message,
  percent,
  elapsedLabel,
}: ExportProgress) {
  return (
    <div
      className="rounded-lg border px-3 py-3"
      style={{ borderColor: "var(--border-color)" }}
      aria-busy="true"
    >
      <div className="flex items-center gap-2">
        <Loader2
          size={14}
          className="animate-spin shrink-0"
          aria-hidden="true"
          focusable="false"
        />
        <p
          className="text-xs m-0 flex-1 min-w-0"
          style={{ color: "var(--text-secondary)" }}
        >
          {message || "Exporting"}
        </p>
        <p
          className="text-xs m-0 shrink-0"
          style={{ color: "var(--text-tertiary)" }}
        >
          Elapsed: {elapsedLabel}
        </p>
      </div>

      {percent === null ? null : (
        <div
          className="mt-2 h-1.5 rounded-full overflow-hidden"
          style={{ backgroundColor: "var(--border-color)" }}
          role="progressbar"
          aria-label="Upscale inference progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${percent}% of the upscale pass`}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${percent}%`,
              backgroundColor: "var(--color-primary-600)",
            }}
          />
        </div>
      )}
    </div>
  );
}
