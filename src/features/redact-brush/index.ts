/** Public surface of the redact-brush slice (only import path from outside). */
export { default } from "./RedactBrushPage.tsx";
export type {
  RedactBrushViewModel,
  RedactPreviewCardProps,
  RedactSettingsCardProps,
  RedactExportCardProps,
} from "./hooks/useRedactBrush.js";
export type { RedactRegion, RedactStyle } from "./lib/redactRenderer.js";
