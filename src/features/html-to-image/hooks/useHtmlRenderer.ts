import { useEffect, useRef, useState } from "react";
import { renderHtmlMarkupCapture, renderUrlCapture } from "../lib/index.js";
import type { HtmlCaptureResult, HtmlRenderOptions } from "../lib/index.js";
import type { HtmlSourceMode } from "../lib/htmlConstants.js";

export type HtmlRenderResult = HtmlCaptureResult & {
  viewportWidth: number;
  viewportHeight: number;
  fullPage: boolean;
  scaleFactor: number;
  sourceMode: HtmlSourceMode;
};

export type UseHtmlRendererParams = {
  sourceMode: HtmlSourceMode;
  markup: string;
  urlInput: string;
  renderOptions: HtmlRenderOptions;
};

export default function useHtmlRenderer({
  sourceMode,
  markup,
  urlInput,
  renderOptions,
}: UseHtmlRendererParams) {
  const [isRendering, setIsRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<HtmlRenderResult | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const hasInput = sourceMode === "html" ? markup.trim() : urlInput.trim();
    if (!hasInput) {
      setResult(null);
      setError(null);
      setIsRendering(false);
      return undefined;
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    // Set before the debounce, not inside it: the 260 ms window is exactly when
    // a user who typed and clicked lands, and `capturedCanvas` still holds the
    // previous document through all of it. Measured on the built app: a PNG
    // clicked at fill+0..300 ms exported the previous document 4/4 times (zero
    // red pixels in a 1568x1028 raster whose centre should have been #ff0000),
    // and the export button was enabled for every one of those clicks.
    setIsRendering(true);
    setError(null);

    let active = true;
    debounceRef.current = setTimeout(async () => {
      try {
        const capture =
          sourceMode === "html"
            ? await renderHtmlMarkupCapture(markup, renderOptions)
            : await renderUrlCapture(urlInput, renderOptions);

        if (!active) return;
        setResult({
          ...capture,
          assetIssues: capture.assetIssues || [],
          viewportWidth: renderOptions.width,
          viewportHeight: renderOptions.height,
          fullPage: renderOptions.fullPage,
          scaleFactor: renderOptions.scaleFactor,
          sourceMode,
        });
      } catch (renderError) {
        console.error(renderError);
        if (active) {
          // NOTE: JS read `.message` off any thrown value; non-Error throws
          // yielded undefined and hit the fallback (preserved here).
          const message =
            renderError instanceof Error ? renderError.message : "";
          setError(message || "Failed to render HTML preview.");
          setResult(null);
        }
      } finally {
        if (active) {
          setIsRendering(false);
        }
      }
    }, 260);

    return () => {
      active = false;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [markup, renderOptions, sourceMode, urlInput]);

  return {
    error,
    isRendering,
    result,
    setError,
  };
}
