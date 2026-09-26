import { useMemo, useState } from "react";
import {
  DEFAULT_HTML_TO_IMAGE_SETTINGS,
  HTML_SCREEN_PRESETS,
} from "../lib/htmlConstants.js";
import type {
  HtmlHeightPreset,
  HtmlWidthPreset,
} from "../lib/htmlConstants.js";
import {
  resolveViewportHeight,
  resolveViewportWidth,
} from "../lib/htmlHelpers.js";

export default function useHtmlViewport() {
  const [widthPreset, setWidthPreset] = useState<HtmlWidthPreset>(
    DEFAULT_HTML_TO_IMAGE_SETTINGS.widthPreset,
  );
  const [customWidth, setCustomWidth] = useState<number>(
    DEFAULT_HTML_TO_IMAGE_SETTINGS.customWidth,
  );
  const [heightPreset, setHeightPreset] = useState<HtmlHeightPreset>(
    DEFAULT_HTML_TO_IMAGE_SETTINGS.heightPreset,
  );
  const [customHeight, setCustomHeight] = useState<number>(
    DEFAULT_HTML_TO_IMAGE_SETTINGS.customHeight,
  );

  const viewportWidth = useMemo(
    () => resolveViewportWidth(widthPreset, customWidth, HTML_SCREEN_PRESETS),
    [widthPreset, customWidth],
  );

  const viewportHeight = useMemo(
    () => resolveViewportHeight(heightPreset, customHeight),
    [heightPreset, customHeight],
  );

  return {
    widthPreset,
    customWidth,
    heightPreset,
    customHeight,
    viewportWidth,
    viewportHeight,
    setWidthPreset,
    setCustomWidth,
    setHeightPreset,
    setCustomHeight,
  };
}
