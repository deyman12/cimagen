/** Public surface of the meme-generator slice (only import path from outside). */
export { default } from "./MemeGeneratorPage.tsx";
export type {
  MemeGeneratorViewModel,
  MemePreviewSectionProps,
  MemeTemplateGalleryProps,
  MemeToolbarProps,
  MemeLayersPanelProps,
} from "./hooks/useMemeEditor.js";
export type {
  MemeLayer,
  MemeLayerType,
  MemeBound,
  MemeRenderOptions,
  MemeRenderResult,
  MemeTemplate,
  MemeRangeField,
  MemeRangeFieldKey,
  MemeRangeFieldPatch,
} from "./lib/index.js";
