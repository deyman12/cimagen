import { Check, Copy, ExternalLink } from "lucide-react";
import type { QrScanCardProps } from "../hooks/useQrCodeStudio.js";

export default function QrScanCard({
  copied,
  isScanning,
  onCopyResult,
  result,
  resultIsUrl,
}: QrScanCardProps) {
  return (
    <div
      className="rounded-xl border p-5 space-y-5"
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
        Scan Result
      </h2>
      <div
        className="pt-1 border-t space-y-3"
        style={{ borderColor: "var(--border-color)" }}
      >
        {result.status === "idle" && (
          <p className="text-sm m-0" style={{ color: "var(--text-tertiary)" }}>
            Upload an image on the left and the decoded text appears here.
            Decoding runs on this device — the image is never uploaded.
          </p>
        )}
        {isScanning && (
          <p className="text-sm m-0" style={{ color: "var(--text-tertiary)" }}>
            Looking for a QR code...
          </p>
        )}
        {result.status === "not-found" && !isScanning && (
          <p className="text-sm m-0" style={{ color: "var(--text-secondary)" }}>
            No QR code found in that image. A sharper, closer or uncropped
            copy usually scans better.
          </p>
        )}
        {result.status === "found" && (
          <>
            <p
              className="text-sm m-0 break-all rounded-lg px-3 py-2"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                color: "var(--text-primary)",
              }}
            >
              {result.text}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void onCopyResult()}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium cursor-pointer border transition-all"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  color: "var(--text-secondary)",
                  borderColor: "var(--border-color)",
                }}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? "Copied" : "Copy"}
              </button>
              {resultIsUrl && (
                <a
                  href={result.text}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium no-underline border transition-all"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    color: "var(--text-secondary)",
                    borderColor: "var(--border-color)",
                  }}
                >
                  <ExternalLink size={14} />
                  Open link
                </a>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
