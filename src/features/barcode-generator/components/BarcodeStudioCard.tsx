import type { BarcodeStudioCardProps } from "../hooks/useBarcodeGenerator.js";

export default function BarcodeStudioCard({
  encodedText,
  isValid,
  previewCanvasRef,
  text,
  validationMessage,
  onTextChange,
}: BarcodeStudioCardProps) {
  return (
    <div
      className="rounded-xl border overflow-hidden relative"
      style={{
        borderColor: "var(--border-color)",
        boxShadow: "var(--card-shadow)",
        backgroundColor: "var(--card-bg)",
      }}
    >
      <div
        className="flex items-center justify-between px-4 py-3 border-b"
        style={{ borderColor: "var(--border-color)" }}
      >
        <span
          className="text-sm font-medium truncate"
          style={{ color: "var(--text-secondary)" }}
        >
          {encodedText ?? "barcode-preview"}
        </span>
      </div>

      <div className="p-4 space-y-4">
        <div
          className="flex justify-center p-4 rounded-lg overflow-x-auto"
          style={{ backgroundColor: "var(--bg-tertiary)" }}
        >
          {isValid ? (
            <canvas ref={previewCanvasRef} className="block max-w-full h-auto" />
          ) : (
            <div
              className="flex flex-col items-center justify-center py-16"
              style={{ color: "var(--text-tertiary)" }}
            >
              <p className="text-sm m-0">
                Type below and your barcode appears here
              </p>
            </div>
          )}
        </div>
        <label
          className="block text-sm font-medium"
          style={{ color: "var(--text-secondary)" }}
          htmlFor="barcode-generator-text"
        >
          Text to encode
        </label>
        <input
          id="barcode-generator-text"
          type="text"
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          placeholder="Hello, or 590123412345 for EAN-13..."
          className="w-full rounded-lg border px-3 py-2 text-sm"
          style={{
            borderColor: "var(--border-color)",
            backgroundColor: "var(--bg-tertiary)",
            color: "var(--text-primary)",
          }}
        />
        {validationMessage && (
          <p
            className="text-sm m-0"
            role="alert"
            style={{ color: "#ef4444" }}
          >
            {validationMessage}
          </p>
        )}
      </div>
    </div>
  );
}
