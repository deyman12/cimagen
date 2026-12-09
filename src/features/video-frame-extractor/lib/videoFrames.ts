/**
 * Video frame extractor planning: pull still frames out of a video at
 * chosen timestamps, entirely in the browser.
 *
 * The planning half is pure — timestamp labels, frame file names,
 * percentage presets, file recognition — and is what the unit layer
 * pins. The capture half (seeking a `<video>` and drawing it to a
 * canvas) lives in the feature hook, where the element is.
 */

import JSZip from "jszip";

/** The most frames one extraction accepts. */
export const MAX_VIDEO_FRAMES = 20;

/** File-picker accept value for videos. */
export const VIDEO_ACCEPT = "video/*,.mkv,.mov";

/** True for a file that looks like a video. */
export function isVideoFile(file: File | null | undefined): boolean {
  if (!file) return false;
  if (file.type.startsWith("video/")) return true;
  const name = file.name.toLowerCase();
  return [".mp4", ".webm", ".mov", ".mkv", ".m4v"].some((ext) => name.endsWith(ext));
}

/**
 * A timestamp as a person reads it: `m:ss.t` under an hour, `h:mm:ss.t`
 * above it. Negative or non-finite input reads as the start.
 */
export function timestampLabel(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00.0";
  const total = Math.round(seconds * 10) / 10;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const secText = secs.toFixed(1).padStart(4, "0");
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${secText}`;
  }
  return `${minutes}:${secText}`;
}

/** The second a percentage of `duration` lands on (0-100, clamped). */
export function percentTimestamp(duration: number, percent: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  const clamped = Math.min(100, Math.max(0, percent));
  return Math.round(((duration * clamped) / 100) * 10) / 10;
}

/**
 * The download name for one captured frame: the video's base name, the
 * word `frame`, the 1-based index zero-padded to the width of the frame
 * count, and the capture time — `clip_frame-02_at-1.5s.png`.
 */
export function frameFilename(
  base: string,
  index: number,
  total: number,
  seconds: number,
  format: "png" | "jpg",
): string {
  const width = Math.max(2, String(total).length);
  const at = (Math.round(seconds * 10) / 10).toFixed(1);
  return `${base}_frame-${String(index).padStart(width, "0")}_at-${at}s.${format}`;
}

/** Pack captured frame blobs into one ZIP blob, in capture order. */
export async function buildFramesZip(
  frames: Array<{ blob: Blob; filename: string }>,
): Promise<Blob> {
  const zip = new JSZip();
  for (const frame of frames) {
    zip.file(frame.filename, frame.blob);
  }
  return zip.generateAsync({ type: "blob" });
}
