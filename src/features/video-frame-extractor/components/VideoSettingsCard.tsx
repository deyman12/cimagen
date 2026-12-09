import { useId } from "react";
import { Camera } from "lucide-react";
import RangeField from "../../../shared/ui/RangeField.tsx";
import type { VideoSettingsCardProps } from "../hooks/useVideoFrameExtractor.js";
import { percentTimestamp, timestampLabel } from "../lib/videoFrames.js";

const PERCENT_PRESETS = [0, 25, 50, 75, 100] as const;

export default function VideoSettingsCard({
  captureTime,
  duration,
  frameCount,
  hasVideo,
  isCapturing,
  maxFrames,
  onCaptureFrame,
  onCaptureTimeChange,
  onClearFrames,
  onClearVideo,
}: VideoSettingsCardProps) {
  const groupId = useId();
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
        <RangeField
          label="Capture time"
          value={captureTime}
          min={0}
          max={Math.max(duration, 0)}
          step={0.1}
          onChange={onCaptureTimeChange}
          format={(value) => timestampLabel(value)}
          hint={
            duration > 0
              ? `The video runs ${timestampLabel(duration)}. Capturing seeks the player to this time.`
              : "Load a video to set a capture time."
          }
        />
        <span
          id={groupId}
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          Jump to
        </span>
        <div
          role="group"
          aria-labelledby={groupId}
          className="grid grid-cols-5 gap-2"
        >
          {PERCENT_PRESETS.map((percent) => (
            <button
              key={percent}
              type="button"
              disabled={!hasVideo}
              onClick={() => onCaptureTimeChange(percentTimestamp(duration, percent))}
              className="px-2 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer border outline-none"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                color: "var(--text-secondary)",
                borderColor: "var(--border-color)",
              }}
            >
              {`${percent}%`}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onCaptureFrame}
          disabled={!hasVideo || isCapturing || frameCount >= maxFrames}
          className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer border outline-none"
          style={{
            backgroundColor: "var(--color-primary-600)",
            color: "#ffffff",
            borderColor: "var(--color-primary-600)",
          }}
        >
          <Camera size={16} />
          {`Capture frame at ${timestampLabel(captureTime)}`}
        </button>
      </div>
      <div
        className="space-y-3 pt-1 border-t"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {`Frames (${frameCount} of ${maxFrames})`}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClearFrames}
            disabled={frameCount === 0}
            className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-secondary)",
              borderColor: "var(--border-color)",
            }}
          >
            Clear frames
          </button>
          <button
            type="button"
            onClick={onClearVideo}
            disabled={!hasVideo}
            className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-secondary)",
              borderColor: "var(--border-color)",
            }}
          >
            Remove video
          </button>
        </div>
        <p className="text-xs m-0" style={{ color: "var(--text-tertiary)" }}>
          Frames are captured as PNG stills at the video's own resolution.
          The last fraction of a second cannot be seeked to in some files,
          so captures near the end land just before it.
        </p>
      </div>
    </div>
  );
}
