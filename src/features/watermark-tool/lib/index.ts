/**
 * watermark-tool lib barrel. Re-exports the public helpers formerly spread across
 * src/utils/watermark/* (values) plus the slice's types. CQ-102 (splitting the
 * dense renderer further) is intentionally deferred — only relocation + typing.
 */
export {
  createImageLayer,
  createTextLayer,
  drawCanvas,
  formatFileSize,
  getColorInputValue,
  getTimestamp,
  nudgeRangeInput,
  scaleCanvas,
} from "./editorLayerUtils.js";
export {
  exportBatchWatermark,
} from "./batchWatermark.js";
export {
  exportWatermarkedCanvas,
  renderWatermarkLayers,
} from "./watermarkRenderer.js";
export {
  getWatermarkTemplateGroups,
  WATERMARK_TEMPLATES,
} from "./watermarkTemplates.js";

export type {
  StampLayer,
  WatermarkBatchOptions,
  WatermarkBound,
  WatermarkImageItem,
  WatermarkLayer,
  WatermarkRect,
  WatermarkRenderOptions,
  WatermarkRenderResult,
  WatermarkTemplate,
} from "./watermarkTypes.js";
