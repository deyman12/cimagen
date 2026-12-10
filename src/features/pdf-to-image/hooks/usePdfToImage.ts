import { useCallback, useEffect, useRef, useState } from "react";
import { useBeforeUnload } from "../../../shared/hooks/useBeforeUnload.js";
import {
  downloadBlob,
  exportCanvasToBlob,
  stripExtension,
} from "../../../shared/lib/exportImage.js";
import useExportSingleFlight from "../../../shared/hooks/useExportSingleFlight.js";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  PDF_SCALE_OPTIONS,
  buildPdfPagesZip,
  destroyPdfDocument,
  isPdfFile,
  loadPdfDocument,
  pageFilename,
  pagePixelSize,
  renderPdfPage,
  type PdfPageFormat,
} from "../lib/pdfToImage.js";

export interface PdfPagePreview {
  page: number;
  src: string;
  width: number;
  height: number;
}

export type PdfToImageViewModel = ReturnType<typeof usePdfToImage>;
export type PdfToImagePreviewCardProps = PdfToImageViewModel["previewCard"];
export type PdfToImageSettingsCardProps = PdfToImageViewModel["settingsCard"];
export type PdfToImageExportCardProps = PdfToImageViewModel["exportCard"];

const ACCEPT = "application/pdf,.pdf";
/** Long edge, in pixels, of the page thumbnails in the preview grid. */
const PREVIEW_EDGE = 360;

export default function usePdfToImage() {
  const [fileName, setFileName] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [pageSizePt, setPageSizePt] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [previews, setPreviews] = useState<PdfPagePreview[]>([]);
  const [format, setFormat] = useState<PdfPageFormat>("png");
  const [scaleId, setScaleId] = useState("1");
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  const loadTicketRef = useRef(0);
  const flight = useExportSingleFlight();

  useBeforeUnload(isDirty);

  const scaleOption =
    PDF_SCALE_OPTIONS.find((entry) => entry.id === scaleId) || PDF_SCALE_OPTIONS[0]!;
  const baseName = fileName ? stripExtension(fileName) : "document";
  const outputSize = pageSizePt
    ? pagePixelSize(pageSizePt.width, pageSizePt.height, scaleOption.scale)
    : null;

  const clearDocument = useCallback(() => {
    loadTicketRef.current += 1;
    if (pdfRef.current) {
      void destroyPdfDocument(pdfRef.current);
      pdfRef.current = null;
    }
    setFileName("");
    setPageCount(0);
    setPageSizePt(null);
    setPreviews([]);
    setError(null);
  }, []);

  useEffect(() => clearDocument, [clearDocument]);

  const acceptFile = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      if (!isPdfFile(file)) {
        setError("Please select a valid PDF file.");
        return;
      }
      clearDocument();
      const ticket = loadTicketRef.current;
      setIsLoading(true);
      setError(null);
      try {
        const pdf = await loadPdfDocument(file);
        if (ticket !== loadTicketRef.current) {
          void destroyPdfDocument(pdf);
          return;
        }
        pdfRef.current = pdf;
        const firstPage = await pdf.getPage(1);
        const viewport = firstPage.getViewport({ scale: 1 });
        setFileName(file.name);
        setPageCount(pdf.numPages);
        setPageSizePt({ width: viewport.width, height: viewport.height });
        setIsDirty(true);

        const scale = Math.min(
          PREVIEW_EDGE / viewport.width,
          PREVIEW_EDGE / viewport.height,
        );
        const rendered: PdfPagePreview[] = [];
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          const canvas = await renderPdfPage(pdf, pageNumber, scale);
          if (ticket !== loadTicketRef.current) return;
          rendered.push({
            page: pageNumber,
            src: canvas.toDataURL("image/jpeg", 0.72),
            width: canvas.width,
            height: canvas.height,
          });
        }
        setPreviews(rendered);
      } catch (loadError) {
        console.error(loadError);
        if (ticket === loadTicketRef.current) {
          setError(
            "That file could not be read as a PDF. It may be damaged or password-protected.",
          );
        }
      } finally {
        if (ticket === loadTicketRef.current) setIsLoading(false);
      }
    },
    [clearDocument],
  );

  const handleDownloadPage = async (pageNumber: number): Promise<void> => {
    const pdf = pdfRef.current;
    if (!pdf || isExporting) return;
    if (!flight.tryBegin(`page-${pageNumber}`)) return;
    setError(null);
    try {
      const canvas = await renderPdfPage(pdf, pageNumber, scaleOption.scale);
      const blob = await exportCanvasToBlob(canvas, format, 0.92);
      downloadBlob(blob, pageFilename(baseName, pageNumber, pdf.numPages, format));
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          `Failed to render page ${pageNumber}.`,
      );
    } finally {
      flight.end(`page-${pageNumber}`);
    }
  };

  const handleExportZip = async (): Promise<void> => {
    const pdf = pdfRef.current;
    if (!pdf || isExporting) return;
    if (!flight.tryBegin("zip")) return;
    setIsExporting(true);
    setError(null);
    try {
      const blob = await buildPdfPagesZip(pdf, baseName, format, scaleOption.scale);
      downloadBlob(blob, `${baseName}_pages.zip`);
      setIsDirty(false);
    } catch (exportError) {
      console.error(exportError);
      setError(
        (exportError instanceof Error ? exportError.message : undefined) ||
          "Failed to export the pages as a ZIP.",
      );
    } finally {
      flight.end("zip");
      setIsExporting(false);
    }
  };

  return {
    exportCard: {
      disabled: pageCount === 0 || isLoading || isExporting,
      exportMetadata: [
        ["File", fileName || "-"],
        ["Pages", pageCount > 0 ? String(pageCount) : "-"],
        ["Format", format.toUpperCase()],
        [
          "Page size",
          outputSize ? `${outputSize.width} × ${outputSize.height}` : "-",
        ],
      ] as Array<[string, string]>,
      isExporting,
      onExportZip: handleExportZip,
    },
    pageState: { error },
    previewCard: {
      fileInputRef: inputRef,
      fileName,
      inputAccept: ACCEPT,
      isLoading,
      onAcceptFile: (file: File | null | undefined) => void acceptFile(file),
      onDownloadPage: handleDownloadPage,
      onFileChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        void acceptFile(event.target.files?.[0]);
        event.target.value = "";
      },
      onOpenFilePicker: () => inputRef.current?.click(),
      pageCount,
      previews,
    },
    settingsCard: {
      fileName,
      format,
      formats: [
        { id: "png", label: "PNG" },
        { id: "jpg", label: "JPG" },
      ] as Array<{ id: PdfPageFormat; label: string }>,
      hasDocument: pageCount > 0,
      onClearDocument: clearDocument,
      onFormatChange: setFormat,
      onScaleChange: setScaleId,
      scaleId,
      scales: PDF_SCALE_OPTIONS,
    },
  };
}
