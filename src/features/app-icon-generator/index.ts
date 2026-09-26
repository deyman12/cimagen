/** Public surface of the app-icon-generator slice (only import path from outside). */
export { default } from "./AppIconGeneratorPage.tsx";
export type {
  AppIconGeneratorViewModel,
  AppIconPreviewCardProps,
  AppIconSettingsCardProps,
  AppIconExportCardProps,
} from "./hooks/useAppIconGenerator.js";
export type {
  AppIconBadge,
  AppIconGenerateOptions,
  AppIconPreviewIcons,
} from "./lib/appIconGenerator.js";
