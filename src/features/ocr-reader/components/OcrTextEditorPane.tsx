import { useId } from "react";
import { FileText } from "lucide-react";
import JobProgress from "../../../shared/ui/JobProgress.tsx";
import useAnnounceStatus from "../../../shared/hooks/useAnnounceStatus.js";
import type { OcrResultCardProps } from "../hooks/useOcrReader.js";

type OcrTextEditorPaneProps = Pick<
  OcrResultCardProps,
  | "hasImage"
  | "isProcessing"
  | "ocrText"
  | "onTextChange"
  | "progress"
  | "statusText"
  | "wordCount"
>;

export default function OcrTextEditorPane({
  hasImage,
  isProcessing,
  ocrText,
  onTextChange,
  progress,
  statusText,
  wordCount,
}: OcrTextEditorPaneProps) {
  // OCR was one of the five features that announced nothing while working
  // (reports/79), and at 3-6 s it is the long one. The floor string is the
  // app-wide one; the stage line is read from the surface itself.
  useAnnounceStatus(isProcessing, "Processing...");
  const resultTitleId = useId();
  return (
    <div
      className="rounded-lg border overflow-hidden"
      style={{
        borderColor: "var(--border-color)",
        backgroundColor: "var(--card-bg)",
      }}
    >
      <div
        className="px-4 py-3 border-b flex items-center justify-between gap-3"
        style={{
          borderColor: "var(--border-color)",
          backgroundColor: "var(--bg-tertiary)",
        }}
      >
        <div>
          <p
            id={resultTitleId}
            className="text-sm font-medium m-0"
            style={{ color: "var(--text-secondary)" }}
          >
            OCR Result
          </p>
          <p
            className="text-xs mt-1 mb-0"
            style={{ color: "var(--text-tertiary)" }}
          >
            Edit the recognized text before copying or exporting it.
          </p>
        </div>

        <div className="text-right">
          <p
            className="text-xs font-medium m-0"
            style={{ color: "var(--text-secondary)" }}
          >
            {wordCount} words
          </p>
        </div>
      </div>

      <div
        className="relative p-4 min-h-[320px]"
        style={{ backgroundColor: "var(--bg-tertiary)" }}
      >
        <textarea
          aria-labelledby={resultTitleId}
          value={ocrText}
          onChange={(event) => onTextChange(event.target.value)}
          disabled={!hasImage || (isProcessing && !ocrText)}
          placeholder={
            hasImage
              ? "Recognized text will appear here..."
              : "Upload an image to extract text."
          }
          className="w-full min-h-[288px] resize-none rounded-lg border outline-none px-3 py-3 text-sm leading-6"
          style={{
            borderColor: "var(--border-color)",
            backgroundColor: "var(--card-bg)",
            color: "var(--text-primary)",
          }}
        />

        {!ocrText && !isProcessing && !hasImage ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <FileText
              size={42}
              className="mb-3 opacity-40"
              style={{ color: "var(--text-tertiary)" }}
            />
            <p
              className="text-sm m-0"
              style={{ color: "var(--text-tertiary)" }}
            >
              OCR output appears here after you upload an image.
            </p>
          </div>
        ) : null}

        {isProcessing ? (
          <div
            className="absolute inset-x-4 bottom-4 rounded-lg border px-3 py-2"
            style={{
              borderColor: "var(--border-color)",
              backgroundColor: "rgba(255,255,255,0.92)",
            }}
          >
            <JobProgress
              barLabel="OCR recognition progress"
              // The hook seeds `progress` at 0 before the library's first
              // measured tick, so 0 means "nothing measured yet" here — which
              // is how this surface already treated it (`progress ? … : ""`).
              percent={progress || null}
              stage={statusText}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
