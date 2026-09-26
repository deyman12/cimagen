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

    let active = true;
    debounceRef.current = setTimeout(async () => {
      setIsRendering(true);
      setError(null);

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
