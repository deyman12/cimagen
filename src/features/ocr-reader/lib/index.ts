export { OCR_LANGUAGE_OPTIONS, getOcrLanguageOption } from "./ocrConstants.js";
export type { OcrLanguageOption, OcrLanguageValue } from "./ocrConstants.js";
export {
  buildOcrExportMetadata,
  buildOcrJsonPayload,
  countOcrWords,
  downloadOcrJson,
  downloadOcrText,
} from "./ocrExport.js";
export type { OcrJsonPayload } from "./ocrExport.js";
export { preprocessOcrImage, recognizeImageText } from "./ocrProcessor.js";
export type { OcrProgressCallback } from "./ocrProcessor.js";
