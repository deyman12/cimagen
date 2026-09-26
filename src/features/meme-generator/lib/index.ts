/**
 * meme-generator lib barrel. Preserves the re-export surface of the former
 * src/utils/meme-generator/index.js (values only) and adds the slice's types.
 */
export { MEME_FONTS } from "./memeConstants.js";
export {
  createDefaultTextLayer,
  createImageLayer,
  createStickerLayer,
} from "./layerFactories.js";
export { renderMeme } from "./renderer.js";
export {
  getLayerLabel,
  visuallyHiddenInputStyle,
} from "./editorHelpers.js";

export type { MemeLayer, MemeLayerType } from "./layerFactories.js";
export type { MemeBound } from "./previewScaling.js";
export type { MemeRenderOptions, MemeRenderResult } from "./renderer.js";
export type {
  MemeTemplate,
  MemeRangeField,
  MemeRangeFieldKey,
  MemeRangeFieldPatch,
} from "./editorHelpers.js";
