// Unit layer for the frame extractor's pure planning: timestamp
// labels, percentage presets, zero-padded frame file names, and video
// file recognition. Seeking and capture are covered by the browser suite.
import { describe, expect, it } from "vitest";

import {
  frameFilename,
  isVideoFile,
  percentTimestamp,
  timestampLabel,
} from "../../src/features/video-frame-extractor/lib/videoFrames.js";

describe("timestampLabel", () => {
  it("reads minutes, seconds and tenths under an hour", () => {
    expect(timestampLabel(0)).toBe("0:00.0");
    expect(timestampLabel(7.5)).toBe("0:07.5");
    expect(timestampLabel(75)).toBe("1:15.0");
    expect(timestampLabel(599.9)).toBe("9:59.9");
  });

  it("adds hours above an hour and floors nonsense to the start", () => {
    expect(timestampLabel(3661.2)).toBe("1:01:01.2");
    expect(timestampLabel(-3)).toBe("0:00.0");
    expect(timestampLabel(Number.NaN)).toBe("0:00.0");
  });
});

describe("percentTimestamp", () => {
  it("lands on the requested share of the duration", () => {
    expect(percentTimestamp(200, 0)).toBe(0);
    expect(percentTimestamp(200, 25)).toBe(50);
    expect(percentTimestamp(200, 100)).toBe(200);
    expect(percentTimestamp(3, 50)).toBe(1.5);
  });

  it("clamps out-of-range input", () => {
    expect(percentTimestamp(200, 140)).toBe(200);
    expect(percentTimestamp(0, 50)).toBe(0);
  });
});

describe("frameFilename", () => {
  it("pads the index and stamps the capture time", () => {
    expect(frameFilename("clip", 1, 3, 0, "png")).toBe("clip_frame-01_at-0.0s.png");
    expect(frameFilename("clip", 2, 3, 1.5, "png")).toBe("clip_frame-02_at-1.5s.png");
    expect(frameFilename("clip", 12, 120, 61.25, "jpg")).toBe(
      "clip_frame-012_at-61.3s.jpg",
    );
  });
});

describe("isVideoFile", () => {
  it("accepts video mime types and extensions", () => {
    expect(isVideoFile(new File(["x"], "a.bin", { type: "video/mp4" }))).toBe(true);
    expect(isVideoFile(new File(["x"], "clip.WEBM", { type: "" }))).toBe(true);
    expect(isVideoFile(new File(["x"], "clip.mov", { type: "" }))).toBe(true);
  });

  it("rejects other files and empty input", () => {
    expect(isVideoFile(new File(["x"], "photo.png", { type: "image/png" }))).toBe(false);
    expect(isVideoFile(null)).toBe(false);
  });
});
