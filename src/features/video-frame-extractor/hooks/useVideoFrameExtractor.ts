import { useCallback, useEffect, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import { downloadBlob, stripExtension } from "../../../shared/lib/exportImage.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import {
  MAX_VIDEO_FRAMES,
  VIDEO_ACCEPT,
  buildFramesZip,
  frameFilename,
  isVideoFile,
  timestampLabel,
} from "../lib/videoFrames.js";

export interface CapturedFrame {
  id: number;
  time: number;
  thumbSrc: string;
  blob: Blob;
}

export type VideoFrameExtractorViewModel = ReturnType<typeof useVideoFrameExtractor>;
export type VideoPreviewCardProps = VideoFrameExtractorViewModel["previewCard"];
export type VideoSettingsCardProps = VideoFrameExtractorViewModel["settingsCard"];
export type VideoExportCardProps = VideoFrameExtractorViewModel["exportCard"];

/** Seek `video` to `time` and resolve once the frame there is shown. */
function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("The video could not be seeked."));
    };
    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    video.currentTime = time;
  });
}

export default function useVideoFrameExtractor() {
  const [fileName, setFileName] = useState("");
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [videoSize, setVideoSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [captureTime, setCaptureTime] = useState(0);
  const [frames, setFrames] = useState<CapturedFrame[]>([]);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoUrlRef = useRef<string | null>(null);
  const nextIdRef = useRef(1);
  const flight = useExportSingleFlight();

  useBeforeUnload(isDirty);

  useEffect(
    () => () => {
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    },
    [],
  );

  const baseName = fileName ? stripExtension(fileName) : "video";

  const clearVideo = useCallback(() => {
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
    setVideoSrc(null);
    setFileName("");
    setDuration(0);
    setVideoSize(null);
    setCaptureTime(0);
    setFrames([]);
    setError(null);
  }, []);

  const acceptFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      if (!isVideoFile(file)) {
        setError("Please select a valid video file.");
        return;
      }
      clearVideo();
      const url = URL.createObjectURL(file);
      videoUrlRef.current = url;
      setVideoSrc(url);
      setFileName(file.name);
      setError(null);
      setIsDirty(true);
    },
    [clearVideo],
  );

  const handleLoadedMetadata = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setDuration(video.duration || 0);
    setVideoSize({ width: video.videoWidth, height: video.videoHeight });
  }, []);

  const captureFrame = async (time: number): Promise<void> => {
    const video = videoRef.current;
    if (!video || isCapturing) return;
    if (frames.length >= MAX_VIDEO_FRAMES) {
      setError(`An extraction holds at most ${MAX_VIDEO_FRAMES} frames.`);
      return;
    }
    setIsCapturing(true);
    setError(null);
    try {
      const clamped = Math.min(Math.max(time, 0), Math.max(duration - 0.05, 0));
      await seekTo(video, clamped);
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Unable to acquire 2D canvas context.");
      context.drawImage(video, 0, 0);
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/png");
      });
      if (!blob) throw new Error("Failed to capture the frame.");
      const thumb = document.createElement("canvas");
      const thumbScale = Math.min(1, 320 / canvas.width);
      thumb.width = Math.max(1, Math.round(canvas.width * thumbScale));
      thumb.height = Math.max(1, Math.round(canvas.height * thumbScale));
      thumb.getContext("2d")?.drawImage(canvas, 0, 0, thumb.width, thumb.height);
      setFrames((current) => [
        ...current,
        {
          id: nextIdRef.current,
          time: clamped,
          thumbSrc: thumb.toDataURL("image/jpeg", 0.72),
          blob,
        },
      ]);
      nextIdRef.current += 1;
    } catch (captureError) {
      console.error(captureError);
      setError(
        (captureError instanceof Error ? captureError.message : undefined) ||
          "Failed to capture that frame.",
      );
    } finally {
      setIsCapturing(false);
    }
  };

  const removeFrame = (id: number): void => {
    setFrames((current) => current.filter((frame) => frame.id !== id));
  };

  const handleDownloadFrame = (frame: CapturedFrame, index: number): void => {
    downloadBlob(
      frame.blob,
      frameFilename(baseName, index + 1, frames.length, frame.time, "png"),
    );
    setIsDirty(false);
  };

  const handleExportZip = async (): Promise<void> => {
    if (frames.length === 0 || isExporting) return;
    if (!flight.tryBegin("zip")) return;
    setIsExporting(true);
    setError(null);
    try {
      const blob = await buildFramesZip(
        frames.map((frame, index) => ({
          blob: frame.blob,
          filename: frameFilename(baseName, index + 1, frames.length, frame.time, "png"),
        })),
      );
      downloadBlob(blob, `${baseName}_frames.zip`);
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          "Failed to export the frames as a ZIP.",
      );
    } finally {
      flight.end("zip");
      setIsExporting(false);
    }
  };

  return {
    exportCard: {
      disabled: frames.length === 0 || isExporting,
      exportMetadata: [
        ["File", fileName || "-"],
        ["Duration", duration > 0 ? timestampLabel(duration) : "-"],
        [
          "Video size",
          videoSize ? `${videoSize.width} × ${videoSize.height}` : "-",
        ],
        ["Frames", String(frames.length)],
      ] as Array<[string, string]>,
      isExporting,
      onExportZip: handleExportZip,
    },
    pageState: { error },
    previewCard: {
      fileInputRef: inputRef,
      fileName,
      frames,
      hasVideo: videoSrc !== null,
      inputAccept: VIDEO_ACCEPT,
      isCapturing,
      onAcceptFile: acceptFile,
      onDownloadFrame: handleDownloadFrame,
      onFileChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        acceptFile(event.target.files?.[0]);
        event.target.value = "";
      },
      onLoadedMetadata: handleLoadedMetadata,
      onOpenFilePicker: () => inputRef.current?.click(),
      onRemoveFrame: removeFrame,
      videoRef,
      videoSrc,
    },
    settingsCard: {
      captureTime,
      duration,
      frameCount: frames.length,
      hasVideo: videoSrc !== null,
      isCapturing,
      maxFrames: MAX_VIDEO_FRAMES,
      onCaptureFrame: () => void captureFrame(captureTime),
      onCaptureTimeChange: setCaptureTime,
      onClearFrames: () => setFrames([]),
      onClearVideo: clearVideo,
    },
  };
}
