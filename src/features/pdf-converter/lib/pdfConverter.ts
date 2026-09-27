/**
 * Image to PDF converter utility (formerly src/utils/pdfConverter.js).
 * The jsPDF flow is unchanged — this is relocation + typing only.
 */

import jsPDF from "jspdf";

export type PdfPageSize = "A4" | "LETTER";
export type PdfOrientation = "portrait" | "landscape";
export type PdfLayoutMode = "contain" | "cover" | "actual";

/** One queued page: a rasterized image plus its edit state. */
export type PdfImageEntry = {
  canvas: HTMLCanvasElement;
  filename: string;
  id: number;
  rotation: number;
};

/** Options accepted by convertImagesToPdf / generatePdfPreviews. */
export type PdfConverterOptions = {
  pageSize?: string;
  orientation?: PdfOrientation;
  layout?: PdfLayoutMode;
  margin?: number;
  backgroundColor?: string;
  quality?: number;
};

/**
 * Page size presets in mm
 */
export const PAGE_SIZES: Record<
  PdfPageSize,
  { width: number; height: number }
> = {
  A4: { width: 210, height: 297 },
  LETTER: { width: 215.9, height: 279.4 },
};

/**
 * Layout modes for image placement
 */
export const LAYOUT_MODES = {
  CONTAIN: "contain",
  COVER: "cover",
  ACTUAL: "actual",
} as const;

/**
 * Converts images to PDF
 * @param images Array of {canvas, rotation, filename} objects
 * @param options PDF generation options
 * @returns PDF blob
 */
export async function convertImagesToPdf(
  images: PdfImageEntry[],
  options: PdfConverterOptions = {},
): Promise<Blob> {
  const {
    pageSize = "A4",
    orientation = "portrait",
    layout = LAYOUT_MODES.CONTAIN,
    margin = 10,
    backgroundColor = "white",
    quality = 0.92,
  } = options;

  // Get page dimensions. The `pageSize as PdfPageSize` cast preserves the
  // original runtime contract: an unknown pageSize yields undefined here, so
  // the `|| PAGE_SIZES.A4` fallback still fires (noUncheckedIndexedAccess would
  // otherwise treat every known-key lookup as defined).
  let pageDimensions = PAGE_SIZES[pageSize as PdfPageSize] || PAGE_SIZES.A4;

  // Swap dimensions for landscape
  if (orientation === "landscape") {
    pageDimensions = {
      width: pageDimensions.height,
      height: pageDimensions.width,
    };
  }

  // Create PDF
  const pdf = new jsPDF({
    orientation,
    unit: "mm",
    format: pageSize === "AUTO" ? "a4" : pageSize.toLowerCase(),
  });

  let isFirstPage = true;

  for (const image of images) {
    if (!isFirstPage) {
      pdf.addPage();
    }
    isFirstPage = false;

    // Apply rotation if needed
    let canvas = image.canvas;
    if (image.rotation !== 0) {
      canvas = rotateCanvas(image.canvas, image.rotation);
    }

    // Set background color
    if (backgroundColor === "black") {
      pdf.setFillColor(0, 0, 0);
      pdf.rect(0, 0, pageDimensions.width, pageDimensions.height, "F");
    }

    // Calculate image dimensions based on layout mode
    const imgWidth = canvas.width;
    const imgHeight = canvas.height;
    const pageWidth = pageDimensions.width - margin * 2;
    const pageHeight = pageDimensions.height - margin * 2;

    let finalWidth: number, finalHeight: number, x: number, y: number;

    if (layout === LAYOUT_MODES.ACTUAL) {
      // Use actual size (convert pixels to mm at 96 DPI)
      finalWidth = (imgWidth * 25.4) / 96;
      finalHeight = (imgHeight * 25.4) / 96;

      // Center on page
      x = (pageDimensions.width - finalWidth) / 2;
      y = (pageDimensions.height - finalHeight) / 2;
    } else if (layout === LAYOUT_MODES.COVER) {
      // Cover entire page
      const scaleX = pageWidth / imgWidth;
      const scaleY = pageHeight / imgHeight;
      const scale = Math.max(scaleX, scaleY);

      finalWidth = imgWidth * scale;
      finalHeight = imgHeight * scale;

      x = margin + (pageWidth - finalWidth) / 2;
      y = margin + (pageHeight - finalHeight) / 2;
    } else {
      // Contain (default) - fit within page maintaining aspect ratio
      const scaleX = pageWidth / imgWidth;
      const scaleY = pageHeight / imgHeight;
      const scale = Math.min(scaleX, scaleY);

      finalWidth = imgWidth * scale;
      finalHeight = imgHeight * scale;

      x = margin + (pageWidth - finalWidth) / 2;
      y = margin + (pageHeight - finalHeight) / 2;
    }

    // Add image to PDF
    const imgData = canvas.toDataURL("image/jpeg", quality);
    pdf.addImage(imgData, "JPEG", x, y, finalWidth, finalHeight);
  }

  return pdf.output("blob");
}

/**
 * Generates PDF preview as data URLs for all pages
 * @param images Array of {canvas, rotation, filename} objects
 * @param options PDF generation options
 * @returns Array of data URLs for each page
 */
export function generatePdfPreviews(
  images: PdfImageEntry[],
  options: PdfConverterOptions = {},
): string[] {
  if (images.length === 0) return [];

  const {
    pageSize = "A4",
    orientation = "portrait",
    layout = LAYOUT_MODES.CONTAIN,
    margin = 10,
    backgroundColor = "white",
  } = options;

  // Get page dimensions (same pageSize cast/fallback rationale as above).
  let pageDimensions = PAGE_SIZES[pageSize as PdfPageSize] || PAGE_SIZES.A4;

  // Swap dimensions for landscape
  if (orientation === "landscape") {
    pageDimensions = {
      width: pageDimensions.height,
      height: pageDimensions.width,
    };
  }

  const previews: string[] = [];

  for (const image of images) {
    // Create preview canvas for this page
    const previewCanvas = document.createElement("canvas");
    const scale = 2; // Higher resolution for preview
    previewCanvas.width = pageDimensions.width * scale;
    previewCanvas.height = pageDimensions.height * scale;
    const ctx = previewCanvas.getContext("2d");
    // NOTE (behavior freeze): the original dereferenced ctx without a null
    // check; a null context already threw a TypeError, so this explicit throw
    // preserves the "throws in the impossible-null case" behavior.
    if (!ctx) {
      throw new Error("Unable to acquire 2D canvas context");
    }

    ctx.scale(scale, scale);

    // Set background
    if (backgroundColor === "white") {
      ctx.fillStyle = "#ffffff";
    } else {
      ctx.fillStyle = "#000000";
    }
    ctx.fillRect(0, 0, pageDimensions.width, pageDimensions.height);

    // Draw image
    let canvas = image.canvas;
    if (image.rotation !== 0) {
      canvas = rotateCanvas(image.canvas, image.rotation);
    }

    const imgWidth = canvas.width;
    const imgHeight = canvas.height;
    const pageWidth = pageDimensions.width - margin * 2;
    const pageHeight = pageDimensions.height - margin * 2;

    let finalWidth: number, finalHeight: number, x: number, y: number;

    if (layout === LAYOUT_MODES.ACTUAL) {
      finalWidth = (imgWidth * 25.4) / 96;
      finalHeight = (imgHeight * 25.4) / 96;
      x = (pageDimensions.width - finalWidth) / 2;
      y = (pageDimensions.height - finalHeight) / 2;
    } else if (layout === LAYOUT_MODES.COVER) {
      const scaleX = pageWidth / imgWidth;
      const scaleY = pageHeight / imgHeight;
      const scaleVal = Math.max(scaleX, scaleY);
      finalWidth = imgWidth * scaleVal;
      finalHeight = imgHeight * scaleVal;
      x = margin + (pageWidth - finalWidth) / 2;
      y = margin + (pageHeight - finalHeight) / 2;
    } else {
      const scaleX = pageWidth / imgWidth;
      const scaleY = pageHeight / imgHeight;
      const scaleVal = Math.min(scaleX, scaleY);
      finalWidth = imgWidth * scaleVal;
      finalHeight = imgHeight * scaleVal;
      x = margin + (pageWidth - finalWidth) / 2;
      y = margin + (pageHeight - finalHeight) / 2;
    }

    ctx.drawImage(canvas, x, y, finalWidth, finalHeight);

    previews.push(previewCanvas.toDataURL("image/png"));
  }

  return previews;
}

/**
 * Rotates a canvas by specified degrees
 * @param canvas Source canvas
 * @param degrees Rotation in degrees (0, 90, 180, 270)
 * @returns Rotated canvas
 */
function rotateCanvas(
  canvas: HTMLCanvasElement,
  degrees: number,
): HTMLCanvasElement {
  const rotated = document.createElement("canvas");
  const ctx = rotated.getContext("2d");
  // NOTE (behavior freeze): null-context throw mirrors the original (see
  // generatePdfPreviews).
  if (!ctx) {
    throw new Error("Unable to acquire 2D canvas context");
  }

  if (degrees === 90 || degrees === 270) {
    rotated.width = canvas.height;
    rotated.height = canvas.width;
  } else {
    rotated.width = canvas.width;
    rotated.height = canvas.height;
  }

  ctx.translate(rotated.width / 2, rotated.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);

  return rotated;
}

/**
 * Compresses an image canvas
 * @param canvas Source canvas
 * @param quality Quality 0-1
 * @returns Compressed canvas
 */
export async function compressImage(
  canvas: HTMLCanvasElement,
  quality = 0.8,
): Promise<HTMLCanvasElement> {
  return new Promise<HTMLCanvasElement>((resolve) => {
    canvas.toBlob(
      (blob) => {
        // Object URL is revoked once the decode settles; a decode failure
        // still leaves the promise pending, as before.
        const url = URL.createObjectURL(blob as Blob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          const compressed = document.createElement("canvas");
          compressed.width = canvas.width;
          compressed.height = canvas.height;
          const ctx = compressed.getContext("2d");
          // NOTE (behavior freeze): null-context throw mirrors the original.
          if (!ctx) {
            throw new Error("Unable to acquire 2D canvas context");
          }
          ctx.drawImage(img, 0, 0);
          resolve(compressed);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
        };
        // `blob as Blob`: a null blob (encode failure) would throw at
        // createObjectURL in the original too, so the cast keeps that
        // behavior rather than silently swallowing it.
        img.src = url;
      },
      "image/jpeg",
      quality,
    );
  });
}
