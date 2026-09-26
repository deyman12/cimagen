/** Public surface of the svg-converter slice (only import path from outside). */
export { default } from "./SvgConverterPage.tsx";
export type {
  SvgConverterViewModel,
  SvgPreviewCardProps,
  SvgSettingsCardProps,
  SvgExportCardProps,
} from "./hooks/useSvgConverter.js";
export type {
  SvgConvertMode,
  SvgConvertOptions,
} from "./lib/svgConverter.js";
