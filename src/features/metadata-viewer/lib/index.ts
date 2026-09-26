/**
 * metadata-viewer lib barrel. Preserves the re-export surface of the former
 * src/utils/metadata-viewer/index.js (values only), plus slice-typed additions.
 */
export {
  METADATA_METHOD_OPTIONS,
  getMetadataMethodOption,
} from "./metadataMethods.js";
export {
  METADATA_IMAGE_ACCEPT_ATTRIBUTE,
  buildBasicMetadataItems,
  buildExportMetadata,
  buildPreviewBadges,
} from "./metadataFormatting.js";
export { normalizeMetadataTree } from "./metadataNormalization.js";
export {
  buildMetadataTreeText,
  downloadCleanImage,
  downloadMetadataJson,
  downloadMetadataText,
} from "./metadataExport.js";

// Typed additions for hook/component consumers (not part of the old surface).
export type {
  MetadataExtractionResult,
  MetadataGps,
  MetadataJsonValue,
  MetadataMethodName,
} from "./metadataExtractor.js";
export type {
  MetadataMethodOption,
  MetadataTone,
} from "./metadataMethods.js";
export type {
  MetadataBadge,
  MetadataBasicItem,
} from "./metadataFormatting.js";
export type { MetadataTreeNode } from "./metadataNormalization.js";
