/** Public surface of the screenshot-beautifier slice (only import path from outside). */
export { default } from "./ScreenshotBeautifierPage.tsx";
export type {
  ScreenshotBeautifierViewModel,
  ScreenshotPreviewCardProps,
  ScreenshotSettingsCardProps,
  ScreenshotExportCardProps,
} from "./hooks/useScreenshotBeautifier.js";
export type {
  BackdropGradient,
  BackdropMode,
  BeautifyOptions,
} from "./lib/screenshotRenderer.js";
