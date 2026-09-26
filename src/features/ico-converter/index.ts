/** Public surface of the ico-converter slice (only import path from outside). */
export { default } from "./IcoConverterPage.tsx";
export type {
  IcoConverterViewModel,
  IcoPreviewCardProps,
  IcoSettingsCardProps,
  IcoExportCardProps,
} from "./hooks/useIcoConverter.js";
export type { IcoSizes } from "./lib/icoConverter.js";
