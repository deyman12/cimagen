import CreatorCheckbox from "../../../shared/ui/CreatorCheckbox.tsx";
import {
  HISTOGRAM_CHANNELS,
  type HistogramChannel,
} from "../lib/imageHistogram.js";
import type { HistogramSettingsCardProps } from "../hooks/useImageHistogram.js";

const CHANNEL_LABELS: Record<HistogramChannel, string> = {
  red: "Red channel",
  green: "Green channel",
  blue: "Blue channel",
  luminance: "Luminance",
};

const CHANNEL_DESCRIPTIONS: Record<HistogramChannel, string> = {
  red: "The red values of every pixel, 0 to 255.",
  green: "The green values of every pixel, 0 to 255.",
  blue: "The blue values of every pixel, 0 to 255.",
  luminance: "Perceived brightness (Rec. 601 luma) of every pixel.",
};

export default function HistogramSettingsCard({
  fileName,
  hasImage,
  onRemoveImage,
  onToggleChannel,
  visibleChannels,
}: HistogramSettingsCardProps) {
  return (
    <div
      className="rounded-xl border p-5 space-y-5"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
        boxShadow: "var(--card-shadow)",
      }}
    >
      <div>
        <h2
          className="text-sm font-medium m-0"
          style={{ color: "var(--text-secondary)" }}
        >
          Settings
        </h2>
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Channels
        </span>
        {HISTOGRAM_CHANNELS.map((channel) => (
          <CreatorCheckbox
            key={channel}
            checked={visibleChannels[channel]}
            onChange={(checked) => onToggleChannel(channel, checked)}
            label={CHANNEL_LABELS[channel]}
            description={CHANNEL_DESCRIPTIONS[channel]}
          />
        ))}
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Hiding a channel removes it from the chart, the statistics list
          and the export, and the chart re-scales to the tallest channel
          still visible.
        </p>
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasImage ? `Image (${fileName})` : "Image"}
        </span>
        <button
          type="button"
          onClick={onRemoveImage}
          disabled={!hasImage}
          className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-secondary)",
            borderColor: "var(--border-color)",
          }}
        >
          Remove image
        </button>
      </div>
    </div>
  );
}
