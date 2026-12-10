import { useEffect, useRef } from "react";
import { drawCanvasSurface } from "../../../shared/lib/canvasUtils.js";
import {
  HISTOGRAM_CHANNELS,
  renderHistogramChart,
  type HistogramChannel,
} from "../lib/imageHistogram.js";
import type { HistogramChartCardProps } from "../hooks/useImageHistogram.js";

const CHANNEL_LABELS: Record<HistogramChannel, string> = {
  red: "Red",
  green: "Green",
  blue: "Blue",
  luminance: "Luminance",
};

export default function HistogramChartCard({
  histogram,
  visibleChannels,
}: HistogramChartCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!histogram) return;
    drawCanvasSurface(
      canvasRef.current,
      renderHistogramChart(histogram, visibleChannels),
    );
  }, [histogram, visibleChannels]);

  if (!histogram) return null;

  return (
    <div
      className="rounded-xl border p-5 space-y-4"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <h2
        className="text-sm font-medium m-0"
        style={{ color: "var(--text-secondary)" }}
      >
        Histogram
      </h2>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Histogram chart of the image's channel values"
        className="w-full h-auto block rounded-md border"
        style={{ borderColor: "var(--border-color)" }}
      />
      <div className="space-y-2">
        {HISTOGRAM_CHANNELS.filter(
          (channel) => visibleChannels[channel],
        ).map((channel) => {
          const stats = histogram.stats[channel];
          return (
            <div
              key={channel}
              className="flex flex-wrap items-center gap-x-4 gap-y-1"
            >
              <span
                className="text-sm font-medium"
                style={{
                  color: "var(--text-primary)",
                  minWidth: 84,
                }}
              >
                {CHANNEL_LABELS[channel]}
              </span>
              <span
                className="text-xs"
                style={{ color: "var(--text-tertiary)" }}
              >
                {`Mean ${stats.mean.toFixed(2)}`}
              </span>
              <span
                className="text-xs"
                style={{ color: "var(--text-tertiary)" }}
              >
                {`Std dev ${stats.standardDeviation.toFixed(2)}`}
              </span>
              <span
                className="text-xs"
                style={{ color: "var(--text-tertiary)" }}
              >
                {`Shadows clipped ${stats.shadowClippingPercent.toFixed(2)}%`}
              </span>
              <span
                className="text-xs"
                style={{ color: "var(--text-tertiary)" }}
              >
                {`Highlights clipped ${stats.highlightClippingPercent.toFixed(2)}%`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
