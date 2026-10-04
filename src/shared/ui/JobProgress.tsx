import { Loader2 } from "lucide-react";

/**
 * The app's one progress surface (IN-05).
 *
 * Its shape comes from the `reports/79` census, not from taste: across the 29
 * tools there was exactly one `role="progressbar"`, two features have a measured
 * quantity channel (upscaler, OCR), 24 of the 25 gated preview surfaces announce
 * the same literal `"Processing..."` (the 25th announced nothing), and
 * background removal's labelled surface covered 168 ms of a 365 ms wait. The long
 * jobs are what need a contract, so this is the surface they share; the
 * sub-second creators keep the spinner they already have.
 *
 * The rule it enforces is the one `UpscalerExportProgress` already proved in
 * this app: a measured number gets a determinate bar, and a stage the pipeline
 * cannot measure gets the spinner and **no bar at all**. An indeterminate bar of
 * invented length reads as progress to someone waiting for a number.
 *
 * `aria-busy` marks the surface as a running job; it is not a live region.
 * Stage changes are announced once per change through the app's single
 * `StatusAnnouncer` (see `useUpscalerExport`), because a screen-reader user
 * wants the stage, not a count of percentage ticks.
 */
export type JobProgressProps = {
  /** A stage line the job actually reached. Never a label invented for the UI. */
  stage: string;
  /** Pre-formatted elapsed time, when the job measures one. */
  elapsedLabel?: string;
  /**
   * Light-on-dark text, for the surface that sits inside a preview card over the
   * image instead of on the page's own background.
   */
  onImage?: boolean;
} & (
  | {
      /**
       * `null`/`undefined` is the honest state: the current stage has no
       * measured number, so the surface renders indeterminate.
       */
      percent?: number | null;
      barLabel?: string;
    }
  | {
      /** The job's measured percentage. */
      percent: number;
      /**
       * Accessible name of the determinate bar. A `role="progressbar"` needs a
       * name, so the type refuses a number without one.
       */
      barLabel: string;
    }
);

export default function JobProgress({
  barLabel,
  elapsedLabel,
  onImage = false,
  percent,
  stage,
}: JobProgressProps) {
  // Clamped so an upstream that mis-reports cannot publish a bar past its own
  // declared range.
  const measured =
    typeof percent === "number" && Number.isFinite(percent)
      ? Math.max(0, Math.min(100, Math.round(percent)))
      : null;

  const stageColor = onImage ? "#ffffff" : "var(--text-secondary)";
  const metaColor = onImage ? "rgba(255,255,255,0.8)" : "var(--text-tertiary)";

  return (
    <div aria-busy="true">
      <div className="flex items-center gap-2">
        <Loader2
          size={14}
          className="animate-spin shrink-0"
          style={{ color: metaColor }}
          aria-hidden="true"
          focusable="false"
        />
        <p className="text-xs m-0 flex-1 min-w-0" style={{ color: stageColor }}>
          {stage}
        </p>
        {elapsedLabel ? (
          <p className="text-xs m-0 shrink-0" style={{ color: metaColor }}>
            Elapsed: {elapsedLabel}
          </p>
        ) : null}
      </div>

      {measured === null || !barLabel ? null : (
        <div
          className="mt-2 h-1.5 rounded-full overflow-hidden"
          style={{
            backgroundColor: onImage
              ? "rgba(255,255,255,0.24)"
              : "var(--border-color)",
          }}
          role="progressbar"
          aria-label={barLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={measured}
          aria-valuetext={`${measured}%`}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${measured}%`,
              backgroundColor: onImage ? "#ffffff" : "var(--color-primary-600)",
            }}
          />
        </div>
      )}
    </div>
  );
}
