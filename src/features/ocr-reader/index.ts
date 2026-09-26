/** Public surface of the ocr-reader slice (only import path from outside). */
export { default } from "./OcrReaderPage.tsx";
export type {
  OcrCopyKey,
  OcrReaderViewModel,
  OcrExportCardProps,
  OcrResultCardProps,
  OcrSettingsCardProps,
} from "./hooks/useOcrReader.js";
export type {
  OcrLanguageOption,
  OcrLanguageValue,
  OcrProgressCallback,
} from "./lib/index.js";
