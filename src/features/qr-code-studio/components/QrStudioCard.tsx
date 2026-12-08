import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { ImageIcon, Loader2 } from "lucide-react";
import type { QrStudioCardProps } from "../hooks/useQrCodeStudio.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function QrStudioCard({
  fileInputRef,
  inputAccept,
  isRendering,
  isScanning,
  mode,
  onImageInputChange,
  onModeChange,
  onOpenImagePicker,
  onTextChange,
  qrCanvasRef,
  scanCanvasRef,
  scanImageName,
  scanResult,
  text,
}: QrStudioCardProps) {
  useAnnounceStatus(isRendering || isScanning, "Processing...");
  const tabStyle = (active: boolean) =>
    ({
      backgroundColor: active ? "var(--color-primary-600)" : "var(--bg-tertiary)",
      color: active ? "#ffffff" : "var(--text-secondary)",
      borderColor: active ? "var(--color-primary-600)" : "var(--border-color)",
    }) as const;

  return (
    <div
      className="rounded-xl border overflow-hidden relative"
      style={{
        borderColor: "var(--border-color)",
        boxShadow: "var(--card-shadow)",
        backgroundColor: "var(--card-bg)",
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={inputAccept}
        style={HIDDEN_INPUT_STYLE}
        tabIndex={-1}
        aria-hidden="true"
        onChange={onImageInputChange}
      />

      <div
        className="flex items-center gap-2 px-4 py-3 border-b"
        style={{ borderColor: "var(--border-color)" }}
      >
        <button
          type="button"
          onClick={() => onModeChange("create")}
          className="px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
          style={tabStyle(mode === "create")}
        >
          Create
        </button>
        <button
          type="button"
          onClick={() => onModeChange("scan")}
          className="px-4 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
          style={tabStyle(mode === "scan")}
        >
          Scan
        </button>
      </div>

      {mode === "create" ? (
        <div className="p-4 space-y-4">
          <div
            className="flex justify-center p-4 rounded-lg"
            style={{ backgroundColor: "var(--bg-tertiary)" }}
          >
            {text.trim() ? (
              <canvas
                ref={qrCanvasRef}
                className="block max-w-full h-auto"
                style={{ width: "320px" }}
              />
            ) : (
              <div
                className="flex flex-col items-center justify-center py-16"
                style={{ color: "var(--text-tertiary)" }}
              >
                <p className="text-sm m-0">
                  Type below and your QR code appears here
                </p>
              </div>
            )}
          </div>
          <label
            className="block text-sm font-medium"
            style={{ color: "var(--text-secondary)" }}
            htmlFor="qr-studio-text"
          >
            Text or link to encode
          </label>
          <textarea
            id="qr-studio-text"
            value={text}
            onChange={(event) => onTextChange(event.target.value)}
            rows={3}
            placeholder="https://example.com or any text…"
            className="w-full rounded-lg border px-3 py-2 text-sm"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "var(--bg-tertiary)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      ) : (
        <div className="p-4 space-y-4">
          <div
            className="flex justify-center p-4 rounded-lg"
            style={{ backgroundColor: "var(--bg-tertiary)" }}
          >
            <canvas
              ref={scanCanvasRef}
              className={
                scanResult.status === "idle" && !isScanning
                  ? "hidden"
                  : "block max-w-full h-auto max-h-[420px] object-contain"
              }
            />
            {scanResult.status === "idle" && !isScanning && (
              <button
                type="button"
                onClick={onOpenImagePicker}
                className="flex flex-col items-center justify-center py-16 border-none cursor-pointer"
                style={{ backgroundColor: "transparent", color: "inherit" }}
              >
                <ImageIcon
                  size={48}
                  style={{ color: "var(--text-tertiary)" }}
                  className="mb-3 opacity-40"
                />
                <p
                  className="text-sm m-0"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  Upload an image that contains a QR code
                </p>
              </button>
            )}
            {isScanning && (
              <div className="flex items-center justify-center py-16">
                <Loader2 size={24} className="animate-spin" />
              </div>
            )}
          </div>
          {scanImageName && (
            <p
              className="text-xs m-0"
              style={{ color: "var(--text-tertiary)" }}
            >
              {`Scanning: ${scanImageName}`}
            </p>
          )}
          {scanResult.status !== "idle" && (
            <button
              type="button"
              onClick={onOpenImagePicker}
              className="px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                color: "var(--text-secondary)",
                borderColor: "var(--border-color)",
              }}
            >
              Scan another image
            </button>
          )}
        </div>
      )}
    </div>
  );
}
