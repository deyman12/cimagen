import { sourceToCanvas } from "../../../shared/lib/canvasUtils.js";
import type { PdfImageEntry } from "./pdfConverter.js";
import type { PdfSettings } from "./pdfOptions.js";

export async function createPdfImageEntries(
  files: File[],
): Promise<PdfImageEntry[]> {
  const entries: PdfImageEntry[] = [];

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    // Unreachable at runtime (index < files.length); guard satisfies
    // noUncheckedIndexedAccess without changing behavior.
    if (!file) {
      continue;
    }
    const canvas = await sourceToCanvas(file);

    entries.push({
      canvas,
      filename: file.name,
      id: Date.now() + index,
      rotation: 0,
    });
  }

  return entries;
}

export function ensurePdfFilename(filename: string): string {
  const trimmed = filename.trim();

  if (!trimmed) {
    return `images_${Date.now()}.pdf`;
  }

  return trimmed.toLowerCase().endsWith(".pdf") ? trimmed : `${trimmed}.pdf`;
}

export function buildPdfExportMetadata({
  images,
  settings,
}: {
  images: PdfImageEntry[];
  settings: PdfSettings;
}): Array<[string, string | number]> {
  return [
    ["Pages", images.length],
    ["Size", settings.pageSize],
    [
      "Orientation",
      // `!` justified: orientation/layout are non-empty literal unions, so
      // index 0 is always present (noUncheckedIndexedAccess would widen it).
      settings.orientation[0]!.toUpperCase() + settings.orientation.slice(1),
    ],
    ["Layout", settings.layout[0]!.toUpperCase() + settings.layout.slice(1)],
  ];
}
