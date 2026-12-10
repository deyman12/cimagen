/**
 * PDF to image renderer: turn every page of a PDF document into a PNG or
 * JPG image, entirely in the browser.
 *
 * The planning half is pure — pixel sizes, page file names, file
 * recognition — and is what the unit layer pins. The rendering half loads
 * `pdfjs-dist` lazily inside this module, so the library (and its worker,
 * bundled same-origin through Vite's `?url` handling) only ever reaches
 * the browser when this route is opened.
 */

import JSZip from "jszip";
import type { PDFDocumentProxy } from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { exportCanvasToBlob } from "../../../shared/lib/exportImage.js";
import type { ImageFormat } from "../../../shared/lib/exportTypes.js";

/** The image formats a rendered page can be exported as. */
export type PdfPageFormat = Extract<ImageFormat, "png" | "jpg">;

/** One selectable render scale, in display order. */
export interface PdfScaleOption {
  id: string;
  label: string;
  /** Multiplier over the PDF's own point size (1 = 72 DPI). */
  scale: number;
}

export const PDF_SCALE_OPTIONS: PdfScaleOption[] = [
  { id: "1", label: "72 DPI", scale: 1 },
  { id: "1.5", label: "108 DPI", scale: 1.5 },
  { id: "2", label: "144 DPI", scale: 2 },
  { id: "3", label: "216 DPI", scale: 3 },
];

/** True for a file the browser should hand to the PDF renderer. */
export function isPdfFile(file: File | null | undefined): boolean {
  if (!file) return false;
  if (file.type === "application/pdf") return true;
  return file.name.toLowerCase().endsWith(".pdf");
}

/**
 * The pixel size a page of `widthPt` × `heightPt` points renders to at
 * `scale`. Points are the PDF's own unit (72 per inch), so scale 1 is the
 * page at 72 DPI; both dimensions round to whole pixels and never drop
 * below one.
 */
export function pagePixelSize(
  widthPt: number,
  heightPt: number,
  scale: number,
): { width: number; height: number } {
  return {
    width: Math.max(1, Math.round(widthPt * scale)),
    height: Math.max(1, Math.round(heightPt * scale)),
  };
}

/**
 * The download name for one rendered page: the document's base name, the
 * word `page`, and the 1-based page number zero-padded to the width of
 * the page count (at least two digits, so page 3 of 120 is `003`).
 */
export function pageFilename(
  base: string,
  page: number,
  total: number,
  format: PdfPageFormat,
): string {
  const width = Math.max(2, String(total).length);
  return `${base}_page-${String(page).padStart(width, "0")}.${format}`;
}

/** Loading tasks by document, so a document can be destroyed on replace. */
const loadingTasks = new WeakMap<
  PDFDocumentProxy,
  ReturnType<typeof import("pdfjs-dist").getDocument>
>();

/** Load a PDF document from a file, fetching the renderer on first use. */
export async function loadPdfDocument(file: File): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const data = await file.arrayBuffer();
  const task = pdfjs.getDocument({ data });
  const pdf = await task.promise;
  loadingTasks.set(pdf, task);
  return pdf;
}

/** Release a document loaded by {@link loadPdfDocument} and its worker. */
export async function destroyPdfDocument(pdf: PDFDocumentProxy): Promise<void> {
  const task = loadingTasks.get(pdf);
  if (task) {
    loadingTasks.delete(pdf);
    await task.destroy();
  }
}

/** Render one page of `pdf` onto a fresh canvas at `scale`. */
export async function renderPdfPage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  scale: number,
): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const size = pagePixelSize(base.width, base.height, scale);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to acquire 2D canvas context.");
  await page.render({ canvas, canvasContext: context, viewport }).promise;
  return canvas;
}

/** Render every page of `pdf` and pack the images into one ZIP blob. */
export async function buildPdfPagesZip(
  pdf: PDFDocumentProxy,
  base: string,
  format: PdfPageFormat,
  scale: number,
): Promise<Blob> {
  const zip = new JSZip();
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const canvas = await renderPdfPage(pdf, pageNumber, scale);
    const blob = await exportCanvasToBlob(canvas, format, 0.92);
    zip.file(pageFilename(base, pageNumber, pdf.numPages, format), blob);
  }
  return zip.generateAsync({ type: "blob" });
}
