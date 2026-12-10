/**
 * Histogram computation and chart painting.
 *
 * One pass over the pixels fills the four 256-bin histograms (red, green,
 * blue and luminance) and the sums the channel statistics need, so the
 * statistics and the chart can never disagree about the image they
 * describe. Luminance is the Rec. 601 luma the rest of the toolkit's
 * greyscale conversions use.
 *
 * Clipping is read off the end bins: the shadow figure is the share of
 * pixels sitting at exactly 0 in that channel, the highlight figure the
 * share at exactly 255 — the two piles a photographer means by "blocked
 * shadows" and "blown highlights".
 */
import { createCanvas } from "../../../shared/lib/canvasUtils.js";

export type HistogramChannel = "red" | "green" | "blue" | "luminance";

export const HISTOGRAM_CHANNELS: HistogramChannel[] = [
  "red",
  "green",
  "blue",
  "luminance",
];

export interface ChannelStats {
  mean: number;
  standardDeviation: number;
  /** Share of pixels at exactly 0 in this channel, percent, 2 decimals. */
  shadowClippingPercent: number;
  /** Share of pixels at exactly 255 in this channel, percent, 2 decimals. */
  highlightClippingPercent: number;
}

export interface HistogramData {
  bins: Record<HistogramChannel, Uint32Array>;
  stats: Record<HistogramChannel, ChannelStats>;
  totalPixels: number;
}

export function luminanceOf(r: number, g: number, b: number): number {
  return Math.round(0.299 * r + 0.587 * g + 0.114 * b);
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

export function computeHistogram(imageData: ImageData): HistogramData {
  const { data } = imageData;
  const totalPixels = imageData.width * imageData.height;
  const bins: Record<HistogramChannel, Uint32Array> = {
    red: new Uint32Array(256),
    green: new Uint32Array(256),
    blue: new Uint32Array(256),
    luminance: new Uint32Array(256),
  };
  const sums: Record<HistogramChannel, number> = {
    red: 0,
    green: 0,
    blue: 0,
    luminance: 0,
  };
  const squares: Record<HistogramChannel, number> = {
    red: 0,
    green: 0,
    blue: 0,
    luminance: 0,
  };

  for (let index = 0; index < data.length; index += 4) {
    const r = data[index] ?? 0;
    const g = data[index + 1] ?? 0;
    const b = data[index + 2] ?? 0;
    const l = luminanceOf(r, g, b);
    bins.red[r] = (bins.red[r] ?? 0) + 1;
    bins.green[g] = (bins.green[g] ?? 0) + 1;
    bins.blue[b] = (bins.blue[b] ?? 0) + 1;
    bins.luminance[l] = (bins.luminance[l] ?? 0) + 1;
    sums.red += r;
    sums.green += g;
    sums.blue += b;
    sums.luminance += l;
    squares.red += r * r;
    squares.green += g * g;
    squares.blue += b * b;
    squares.luminance += l * l;
  }

  const stats = {} as Record<HistogramChannel, ChannelStats>;
  for (const channel of HISTOGRAM_CHANNELS) {
    const mean = totalPixels === 0 ? 0 : sums[channel] / totalPixels;
    const variance =
      totalPixels === 0
        ? 0
        : Math.max(0, squares[channel] / totalPixels - mean * mean);
    stats[channel] = {
      mean: round2(mean),
      standardDeviation: round2(Math.sqrt(variance)),
      shadowClippingPercent:
        totalPixels === 0
          ? 0
          : round2(((bins[channel][0] ?? 0) / totalPixels) * 100),
      highlightClippingPercent:
        totalPixels === 0
          ? 0
          : round2(((bins[channel][255] ?? 0) / totalPixels) * 100),
    };
  }

  return { bins, stats, totalPixels };
}

/** The exported chart's fixed size; the on-screen canvas uses the same. */
export const CHART_WIDTH = 960;
export const CHART_HEIGHT = 480;

const CHANNEL_FILLS: Record<HistogramChannel, string> = {
  red: "rgba(239, 68, 68, 0.5)",
  green: "rgba(34, 197, 94, 0.5)",
  blue: "rgba(59, 130, 246, 0.5)",
  luminance: "rgba(30, 41, 59, 0.45)",
};

const PLOT = { left: 56, right: 16, top: 16, bottom: 36 } as const;

/**
 * Paint the chart for the visible channels onto a fresh canvas: white
 * ground, a peak-relative grid, and one translucent fill per channel so
 * overlaps stay readable. The peak is the largest bin among the *visible*
 * channels, so hiding a dominant channel re-scales the rest instead of
 * leaving them flattened under it.
 */
export function renderHistogramChart(
  data: HistogramData,
  visible: Record<HistogramChannel, boolean>,
): HTMLCanvasElement {
  const canvas = createCanvas(CHART_WIDTH, CHART_HEIGHT);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to acquire 2D canvas context.");

  const plotWidth = CHART_WIDTH - PLOT.left - PLOT.right;
  const plotHeight = CHART_HEIGHT - PLOT.top - PLOT.bottom;

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, CHART_WIDTH, CHART_HEIGHT);

  let peak = 0;
  for (const channel of HISTOGRAM_CHANNELS) {
    if (!visible[channel]) continue;
    for (const count of data.bins[channel]) {
      if (count > peak) peak = count;
    }
  }

  context.font = "12px system-ui, sans-serif";
  context.textBaseline = "middle";

  // Gridlines at quarters of the peak, labelled as pixel counts.
  context.strokeStyle = "#e2e8f0";
  context.fillStyle = "#64748b";
  context.textAlign = "right";
  for (let step = 0; step <= 4; step += 1) {
    const y = PLOT.top + plotHeight - (plotHeight * step) / 4;
    context.beginPath();
    context.moveTo(PLOT.left, y);
    context.lineTo(PLOT.left + plotWidth, y);
    context.stroke();
    context.fillText(
      String(Math.round((peak * step) / 4)),
      PLOT.left - 8,
      y,
    );
  }

  // Value axis: 0 and 255 at the ends, the midpoint between them.
  context.textAlign = "center";
  for (const value of [0, 128, 255]) {
    const x = PLOT.left + (plotWidth * value) / 255;
    context.fillText(String(value), x, PLOT.top + plotHeight + 18);
  }

  if (peak > 0) {
    // Luminance first, so the colour channels paint over the grey.
    const order: HistogramChannel[] = [
      "luminance",
      "red",
      "green",
      "blue",
    ];
    for (const channel of order) {
      if (!visible[channel]) continue;
      const channelBins = data.bins[channel];
      context.fillStyle = CHANNEL_FILLS[channel];
      context.beginPath();
      context.moveTo(PLOT.left, PLOT.top + plotHeight);
      for (let bin = 0; bin < 256; bin += 1) {
        const x = PLOT.left + (plotWidth * bin) / 255;
        const y =
          PLOT.top +
          plotHeight -
          ((channelBins[bin] ?? 0) / peak) * plotHeight;
        context.lineTo(x, y);
      }
      context.lineTo(PLOT.left + plotWidth, PLOT.top + plotHeight);
      context.closePath();
      context.fill();
    }
  }

  return canvas;
}
