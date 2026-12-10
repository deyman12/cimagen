/** Public surface of the passport-photo-maker slice (only import path from outside). */
export { default } from "./PassportPhotoMakerPage.tsx";
export type {
  PassportPhotoMakerViewModel,
  PassportPreviewCardProps,
  PassportSettingsCardProps,
  PassportExportCardProps,
} from "./hooks/usePassportPhotoMaker.js";
export type {
  PassportBackground,
  PassportSettings,
  PassportSize,
  SheetPlan,
} from "./lib/passportPhoto.js";
