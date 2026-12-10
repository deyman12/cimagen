import { HIDDEN_INPUT_STYLE } from "../../../shared/lib/hiddenInputStyle.js";
import { Download, FileText, Loader2 } from "lucide-react";
import type { PdfToImagePreviewCardProps } from "../hooks/usePdfToImage.js";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";

export default function PdfToImagePreviewCard({
  fileInputRef,
  fileName,
  inputAccept,
  isLoading,
  onAcceptFile,
  onDownloadPage,
  onFileChange,
  onOpenFilePicker,
  pageCount,
  previews,
}: PdfToImagePreviewCardProps) {
  useAnnounceStatus(isLoading, "Processing...");
  const hasDocument = pageCount > 0;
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
        void onAcceptFile(event.dataTransfer.files?.[0]);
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
          {hasDocument
            ? `${fileName} — ${pageCount} page${pageCount === 1 ? "" : "s"}`
            : "pdf-to-image"}
        </span>
        {isLoading && (
          <Loader2
            size={16}
            className="animate-spin"
            style={{ color: "var(--text-tertiary)" }}
          />
        )}
      </div>

      {hasDocument ? (
        <div
          className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-4"
          style={{ backgroundColor: "var(--bg-tertiary)" }}
        >
          {previews.map((preview) => (
            <div key={preview.page} className="space-y-2">
              <img
                src={preview.src}
                alt={`Page ${preview.page} of the PDF`}
                className="w-full h-auto block rounded-md border"
                style={{ borderColor: "var(--border-color)" }}
              />
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  {`Page ${preview.page}`}
                </span>
                <button
                  type="button"
                  aria-label={`Download page ${preview.page}`}
                  onClick={() => void onDownloadPage(preview.page)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer border transition-all"
                  style={{
                    backgroundColor: "var(--card-bg)",
                    color: "var(--text-secondary)",
                    borderColor: "var(--border-color)",
                  }}
                >
                  <Download size={13} />
                  Download
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpenFilePicker}
          className="w-full flex flex-col items-center justify-center py-24 border-none cursor-pointer"
          style={{ backgroundColor: "var(--bg-tertiary)", color: "inherit" }}
        >
          <FileText
            size={48}
            style={{ color: "var(--text-tertiary)" }}
            className="mb-3 opacity-40"
          />
          <p className="text-sm m-0" style={{ color: "var(--text-tertiary)" }}>
            {isLoading
              ? "Reading the PDF..."
              : "Upload a PDF to convert its pages to images"}
          </p>
        </button>
      )}
    </div>
  );
}
