/**
 * bluearchive-logo lib barrel. Preserves the re-export surface of the former
 * src/utils/bluearchive-logo/index.js (values only), plus slice-typed
 * additions. loadBlueArchiveAssets/ensureBlueArchiveFonts stay internal to the
 * lib (as before) and are reachable only through renderBlueArchiveLogo.
 */
export {
  BLUEARCHIVE_EXPORT_FORMAT_OPTIONS,
  DEFAULT_BLUEARCHIVE_PARAM_SETTINGS,
  DEFAULT_CROSS_OFFSET,
  DEFAULT_HALO_OFFSET,
} from "./constants.js";
export type {
  BlueArchiveExportFormat,
  BlueArchiveExportFormatOption,
  BlueArchiveOffset,
} from "./constants.js";
export {
  buildBlueArchiveClipboardBlob,
  buildBlueArchiveFilename,
  prepareBlueArchiveExportCanvas,
} from "./exportHelpers.js";
export { renderBlueArchiveLogo } from "./renderBlueArchiveLogo.js";
export type {
  BlueArchiveRenderResult,
  RenderBlueArchiveLogoOptions,
} from "./renderBlueArchiveLogo.js";
