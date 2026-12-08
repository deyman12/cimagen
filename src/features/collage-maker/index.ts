/** Public surface of the collage-maker slice (only import path from outside). */
export { default } from "./CollageMakerPage.tsx";
export type {
  CollageMakerViewModel,
  CollagePreviewCardProps,
  CollageSettingsCardProps,
  CollageExportCardProps,
} from "./hooks/useCollageMaker.js";
export type { CollageLayoutId, CollagePlan } from "./lib/collageRenderer.js";
