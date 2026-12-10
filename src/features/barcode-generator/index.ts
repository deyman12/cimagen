/** Public surface of the barcode-generator slice (only import path from outside). */
export { default } from "./BarcodeGeneratorPage.tsx";
export type {
  BarcodeGeneratorViewModel,
  BarcodeStudioCardProps,
  BarcodeSettingsCardProps,
  BarcodeExportCardProps,
} from "./hooks/useBarcodeGenerator.js";
export type {
  BarcodeSettings,
  BarcodeSymbology,
  EncodedBarcode,
} from "./lib/barcode.js";
