import exif from "exif-reader";
import exifr from "exifr";
import ExifReader from "exifreader";

/**
 * Enum defining available metadata extraction methods.
 * All three libraries are kept intentionally: parser redundancy is a product
 * feature (each method surfaces a different view of the same file).
 */
export const MetadataMethod = {
  EXIFR: "exifr",
  EXIF_READER: "exif-reader",
  EXIFREADER: "exifreader",
} as const;

export type MetadataMethodName = (typeof MetadataMethod)[keyof typeof MetadataMethod];

export const MetadataMethodLabel: Record<MetadataMethodName, string> = {
  [MetadataMethod.EXIFR]: "exifr",
  [MetadataMethod.EXIF_READER]: "exif-reader",
  [MetadataMethod.EXIFREADER]: "exifreader",
};

/** JSON-safe value shape produced by sanitizeForJson (bigint/undefined pass through unchanged, as before). */
export type MetadataJsonValue =
  | null
  | undefined
  | string
  | number
  | boolean
  | bigint
  | MetadataJsonValue[]
  | { [key: string]: MetadataJsonValue };

export interface MetadataGps {
  latitude: number;
  longitude: number;
}

/** Extraction result consumed by the UI (exifr / exif-reader / exifreader share this shape). */
export interface MetadataExtractionResult {
  success: boolean;
  data: MetadataJsonValue;
  method: string;
  hasGPS: boolean;
  hasCamera: boolean;
  gps: MetadataGps | null;
  fieldCount: number;
  error?: string;
}

interface SuccessOptions {
  gps?: MetadataGps | null;
  hasCamera?: boolean;
}

/** Narrow any runtime value to a plain key/value record (null for non-objects). */
function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/**
 * Extracts EXIF metadata from an image file using the specified method.
 * Returns structured metadata including GPS and camera information detection.
 */
export async function extractMetadata(
  file: File,
  method: string = MetadataMethod.EXIFR,
): Promise<MetadataExtractionResult> {
  switch (method) {
    case MetadataMethod.EXIFR:
      return extractWithExifr(file);
    case MetadataMethod.EXIF_READER:
      return extractWithExifReader(file);
    case MetadataMethod.EXIFREADER:
      return extractWithExifReaderJs(file);
    default:
      return buildErrorResult(method, `Unsupported metadata method: ${method}`);
  }
}

/** Extracts metadata using the exifr library (TIFF/EXIF/GPS/IFD0/IFD1/IPTC/JFIF). */
async function extractWithExifr(
  file: File,
): Promise<MetadataExtractionResult> {
  try {
    const data: unknown = await exifr.parse(file, true);
    return buildSuccessResult(
      MetadataMethod.EXIFR,
      sanitizeForJson(data) ?? {},
      {
        gps: extractGpsFromExifr(data),
        hasCamera: hasCameraInfo(data),
      },
    );
  } catch (error) {
    return buildErrorResult(MetadataMethod.EXIFR, errorMessage(error));
  }
}

async function extractWithExifReader(
  file: File,
): Promise<MetadataExtractionResult> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const rawExifBuffer = extractRawExifBuffer(arrayBuffer);

    if (rawExifBuffer == null) {
      return buildErrorResult(
        MetadataMethod.EXIF_READER,
        "No raw EXIF APP1 segment found in this image.",
      );
    }

    // NOTE: exif-reader's d.ts types the argument as Node `Buffer`, but the
    // browser runtime consumes this ArrayBuffer unchanged; the cast freezes
    // the exact value the original JS passed in.
    const data = exif(rawExifBuffer as unknown as Buffer);
    return buildSuccessResult(
      MetadataMethod.EXIF_READER,
      sanitizeForJson(data) ?? {},
      {
        gps: extractGpsFromExifReader(data),
        hasCamera:
          hasCameraInfo(asRecord(data)?.Image) ||
          hasCameraInfo(asRecord(data)?.Photo),
      },
    );
  } catch (error) {
    return buildErrorResult(MetadataMethod.EXIF_READER, errorMessage(error));
  }
}

async function extractWithExifReaderJs(
  file: File,
): Promise<MetadataExtractionResult> {
  try {
    const data = await ExifReader.load(file, {
      expanded: true,
      async: true,
      includeUnknown: true,
      computed: true,
    });

    return buildSuccessResult(
      MetadataMethod.EXIFREADER,
      sanitizeForJson(data) ?? {},
      {
        gps: extractGpsFromExifReaderJs(data),
        hasCamera: hasExifReaderJsCameraInfo(data),
      },
    );
  } catch (error) {
    return buildErrorResult(MetadataMethod.EXIFREADER, errorMessage(error));
  }
}

/** Preserve the original `error.message` semantics (undefined for non-Error throws). */
function errorMessage(error: unknown): string | undefined {
  return error instanceof Error ? error.message : undefined;
}

function buildSuccessResult(
  method: string,
  data: MetadataJsonValue,
  options: SuccessOptions = {},
): MetadataExtractionResult {
  const gps = normalizeGps(options.gps);
  return {
    success: true,
    data,
    method,
    hasGPS: gps != null,
    hasCamera: options.hasCamera ?? hasCameraInfo(data),
    gps,
    fieldCount: countMetadataFields(data),
  };
}

function buildErrorResult(
  method: string,
  error?: string,
): MetadataExtractionResult {
  return {
    success: false,
    error,
    method,
    data: {},
    hasGPS: false,
    hasCamera: false,
    gps: null,
    fieldCount: 0,
  };
}

function sanitizeForJson(value: unknown): MetadataJsonValue {
  if (value == null) {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return (value as unknown[]).map((item) => sanitizeForJson(item));
  }

  if (ArrayBuffer.isView(value)) {
    // NOTE: double cast only; TypedArray is ArrayLike<number> at runtime but
    // the ArrayBufferView lib type does not express that.
    return Array.from(value as unknown as ArrayLike<number>);
  }

  if (value instanceof ArrayBuffer) {
    return Array.from(new Uint8Array(value));
  }

  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(
        ([key, nestedValue]) => [key, sanitizeForJson(nestedValue)],
      ),
    );
  }

  // Remaining primitives (string/number/boolean/bigint — and exotic
  // symbol/function values) pass through unchanged, as in the original JS.
  return value as MetadataJsonValue;
}

function extractRawExifBuffer(
  arrayBuffer: ArrayBuffer,
): ArrayBufferLike | null {
  const bytes = new Uint8Array(arrayBuffer);

  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return null;
  }

  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      return null;
    }

    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) {
      return null;
    }

    // The loop bound (offset + 4 <= bytes.length) guarantees these reads are
    // in range; `?? 0` only satisfies noUncheckedIndexedAccess.
    const segmentLength = (bytes[offset + 2] ?? 0) << 8 | (bytes[offset + 3] ?? 0);
    const segmentStart = offset + 4;
    const segmentEnd = segmentStart + segmentLength - 2;

    if (segmentEnd > bytes.length) {
      return null;
    }

    if (
      marker === 0xe1 &&
      segmentLength >= 8 &&
      bytes[segmentStart] === 0x45 &&
      bytes[segmentStart + 1] === 0x78 &&
      bytes[segmentStart + 2] === 0x69 &&
      bytes[segmentStart + 3] === 0x66 &&
      bytes[segmentStart + 4] === 0x00 &&
      bytes[segmentStart + 5] === 0x00
    ) {
      return bytes.slice(segmentStart + 6, segmentEnd).buffer;
    }

    offset += 2 + segmentLength;
  }

  return null;
}

function extractGpsFromExifr(data: unknown): MetadataGps | null {
  const record = asRecord(data);
  return normalizeGps({
    latitude: record?.latitude,
    longitude: record?.longitude,
  });
}

function extractGpsFromExifReader(data: unknown): MetadataGps | null {
  const gps = asRecord(asRecord(data)?.GPSInfo);
  if (gps == null) {
    return null;
  }

  return normalizeGps({
    latitude: dmsToDecimal(gps.GPSLatitude, asString(gps.GPSLatitudeRef)),
    longitude: dmsToDecimal(gps.GPSLongitude, asString(gps.GPSLongitudeRef)),
  });
}

function extractGpsFromExifReaderJs(data: unknown): MetadataGps | null {
  const gps = asRecord(asRecord(data)?.gps);
  if (gps == null) {
    return null;
  }

  return normalizeGps({
    latitude: extractTagNumber(gps.Latitude),
    longitude: extractTagNumber(gps.Longitude),
  });
}

function hasExifReaderJsCameraInfo(data: unknown): boolean {
  const record = asRecord(data);
  return [record?.exif, record?.xmp, record?.makerNotes, record?.file].some(
    (group) => hasCameraInfo(group),
  );
}

function hasCameraInfo(data: unknown): boolean {
  if (data == null || typeof data !== "object") {
    return false;
  }

  const record = data as Record<string, unknown>;
  // NOTE: the duplicate bracketed keys mirror the original source verbatim
  // (behavior freeze); they read the same properties and are harmless.
  return [
    record.Make,
    record.Model,
    record.LensModel,
    record["Make"],
    record["Model"],
    record["Lens Model"],
  ].some((value) => value != null);
}

function normalizeGps(
  gps: { latitude?: unknown; longitude?: unknown } | null | undefined,
): MetadataGps | null {
  const latitude = parseCoordinateValue(gps?.latitude);
  const longitude = parseCoordinateValue(gps?.longitude);

  if (latitude == null || longitude == null) {
    return null;
  }

  return { latitude, longitude };
}

function extractTagNumber(tag: unknown): number | null {
  if (tag == null) {
    return null;
  }

  const record = asRecord(tag);
  return parseCoordinateValue(
    record
      ? (record.computed ?? record.value ?? record.description ?? tag)
      : tag,
  );
}

function parseCoordinateValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric)) {
      return numeric;
    }

    const dmsMatch = trimmed.match(
      /(-?\d+(?:\.\d+)?)\s*(?:deg|°)\s*(\d+(?:\.\d+)?)?'?\s*(\d+(?:\.\d+)?)?"?\s*([NSEW])?/i,
    );
    if (dmsMatch != null) {
      const degrees = Number(dmsMatch[1]);
      const minutes = Number(dmsMatch[2] ?? 0);
      const seconds = Number(dmsMatch[3] ?? 0);
      const ref = asString(dmsMatch[4])?.toUpperCase();
      const absolute = Math.abs(degrees) + minutes / 60 + seconds / 3600;
      const sign = degrees < 0 || ref === "S" || ref === "W" ? -1 : 1;
      return absolute * sign;
    }
  }

  return null;
}

function dmsToDecimal(
  values: unknown,
  ref: string | undefined,
): number | null {
  if (!Array.isArray(values) || values.length === 0) {
    return null;
  }

  const numeric = (values as unknown[]).map((item) => Number(item));
  const [degrees = 0, minutes = 0, seconds = 0] = numeric;
  if (
    !Number.isFinite(degrees) ||
    !Number.isFinite(minutes) ||
    !Number.isFinite(seconds)
  ) {
    return null;
  }

  const decimal = degrees + minutes / 60 + seconds / 3600;
  return ref === "S" || ref === "W" ? -decimal : decimal;
}

function countMetadataFields(value: unknown): number {
  if (value == null) {
    return 0;
  }

  if (Array.isArray(value)) {
    return (value as unknown[]).reduce(
      (total: number, item) => total + countMetadataFields(item),
      0,
    );
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.values(record).reduce(
      (total: number, item) => total + countMetadataFields(item),
      Object.keys(record).length,
    );
  }

  return 1;
}

/**
 * Formats metadata object as human-readable plain text.
 * Converts each key-value pair to "key: value" format, handling arrays and objects.
 */
export function formatMetadataAsText(
  metadata: Record<string, unknown>,
): string {
  const lines: string[] = [];

  for (const [key, value] of Object.entries(metadata)) {
    if (value !== null && value !== undefined) {
      lines.push(`${key}: ${formatValue(value)}`);
    }
  }

  return lines.join("\n");
}

/** Formats a metadata value for text display (arrays, objects, primitives). */
function formatValue(value: unknown): string {
  if (Array.isArray(value)) {
    return (value as unknown[]).join(", ");
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * Removes all metadata from an image file by re-rendering to canvas.
 * Creates a clean copy without EXIF, GPS, or other embedded metadata.
 */
export async function removeMetadata(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        // NOTE (behavior freeze): the original had no null guard here; a null
        // 2d context threw synchronously inside img.onload. A fresh canvas
        // always yields a 2d context in practice, so `!` keeps runtime equal.
        ctx!.drawImage(img, 0, 0);

        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error("Failed to create blob"));
            }
          },
          file.type || "image/jpeg",
        );
      };

      img.onerror = () => reject(new Error("Failed to load image"));
      // readAsDataURL always yields a string; mirrors the svg/ico narrowing precedent.
      img.src = typeof e.target?.result === "string" ? e.target.result : "";
    };

    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

/**
 * Downloads metadata as a timestamped text file:
 * originalname_metadata_timestamp.txt
 */
export function downloadMetadataAsText(
  metadata: Record<string, unknown>,
  originalFilename: string,
): void {
  const text = formatMetadataAsText(metadata);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, -5);
  const filename = `${originalFilename}_metadata_${timestamp}.txt`;

  const blob = new Blob([text], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
