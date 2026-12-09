import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { Download, Film, Loader2, X } from "lucide-react";
import type { VideoPreviewCardProps } from "../hooks/useVideoFrameExtractor.js";
import { timestampLabel } from "../lib/videoFrames.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function VideoPreviewCard({
  fileInputRef,
  fileName,
  frames,
  hasVideo,
  inputAccept,
  isCapturing,
  onAcceptFile,
  onDownloadFrame,
  onFileChange,
  onLoadedMetadata,
  onOpenFilePicker,
  onRemoveFrame,
  videoRef,
  videoSrc,
}: VideoPreviewCardProps) {
  useAnnounceStatus(isCapturing, "Processing...");
  return (
    <div
      className="rounded-xl border overflow-hidden relative"
      style={{
        borderColor: "var(--border-color)",
        boxShadow: "var(--card-shadow)",
        backgroundColor: "var(--card-bg)",
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        onAcceptFile(event.dataTransfer.files?.[0]);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={inputAccept}
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onFileChange}
      />

      <div
        className="flex items-center justify-between px-4 py-3 border-b"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          {hasVideo ? fileName : "video-frame-extractor"}
        </span>
        {isCapturing && (
          <Loader2
            size={16}
            className="animate-spin"
            style={{ color: "var(--text-tertiary)" }}
          />
        )}
      </div>

      {hasVideo && videoSrc ? (
        <>
          <div className="p-4" style={{ backgroundColor: "var(--bg-tertiary)" }}>
            <video
              ref={videoRef}
              src={videoSrc}
              controls
              className="w-full h-auto block max-h-[640px] rounded-md"
              onLoadedMetadata={onLoadedMetadata}
            />
          </div>
          {frames.length > 0 && (
            <div className="p-4">
              <div className="flex flex-wrap gap-3">
                {frames.map((frame, index) => (
                  <div key={frame.id} className="relative space-y-1.5">
                    <img
                      src={frame.thumbSrc}
                      alt={`Captured frame at ${timestampLabel(frame.time)}`}
                      className="w-28 h-auto object-cover rounded-md border block"
                      style={{ borderColor: "var(--border-color)" }}
                    />
                    <button
                      type="button"
                      aria-label={`Remove frame ${index + 1}`}
                      onClick={() => onRemoveFrame(frame.id)}
                      className="absolute -top-2 -right-2 w-5 h-5 flex items-center justify-center rounded-full cursor-pointer border"
                      style={{
                        backgroundColor: "var(--card-bg)",
                        color: "var(--text-secondary)",
                        borderColor: "var(--border-color)",
                      }}
                    >
                      <X size={12} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Download frame ${index + 1}`}
                      onClick={() => onDownloadFrame(frame, index)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer border transition-all"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        color: "var(--text-secondary)",
                        borderColor: "var(--border-color)",
                      }}
                    >
                      <Download size={13} />
                      {timestampLabel(frame.time)}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <button
          type="button"
          onClick={onOpenFilePicker}
          className="w-full flex flex-col items-center justify-center py-24 border-none cursor-pointer"
          style={{ backgroundColor: "var(--bg-tertiary)", color: "inherit" }}
        >
          <Film
            size={48}
            style={{ color: "var(--text-tertiary)" }}
            className="mb-3 opacity-40"
          />
          <p className="text-sm m-0" style={{ color: "var(--text-tertiary)" }}>
            Upload a video to capture still frames from it
          </p>
        </button>
      )}
    </div>
  );
}
