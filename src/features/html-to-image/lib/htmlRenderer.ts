import { buildFetchedHtmlDocument, buildMarkupDocument } from "./htmlParser.js";
import { fetchUrlMarkup } from "./htmlFetcher.js";
import { wait } from "./htmlHelpers.js";
import { captureSandboxDocument } from "./htmlToCanvas.js";
import type { HtmlDocumentDiagnostics } from "./htmlParser.js";
import type { HtmlRenderOptions } from "./htmlConstants.js";

/**
 * html-to-image sandbox rendering. Behavior frozen from the former
 * src/utils/html-to-image/htmlRenderer.js; only types added.
 */

export type HtmlAssetIssueType = "image" | "stylesheet";

export type HtmlAssetIssue = {
  type: HtmlAssetIssueType;
  url: string;
  reason: string;
};

/** Which path produced a sandbox document (drives the diagnostics UI text). */
export type HtmlSandboxSource = "markup" | "url";

export type HtmlCaptureResult = {
  canvas: HTMLCanvasElement;
  captureWidth: number;
  captureHeight: number;
  assetIssues: HtmlAssetIssue[];
  sourceType: HtmlSandboxSource;
  fetchedUrl?: string;
};

export type HtmlSandboxSession = {
  iframe: HTMLIFrameElement;
  doc: Document;
  assetIssues: HtmlAssetIssue[];
  sourceType: HtmlSandboxSource;
  diagnostics?: HtmlDocumentDiagnostics;
  fetchedUrl?: string;
};

function createHiddenIframe(width: number, height: number): HTMLIFrameElement {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-10000px";
  iframe.style.top = "0";
  iframe.style.width = `${width}px`;
  iframe.style.height = `${height}px`;
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  // NOTE (SEC-004 trust boundary): sandbox policy frozen as-is; URI-allowlist
  // hardening landed in htmlParser.ts (absolutizeUrl) on 2026-09-27.
  iframe.setAttribute("sandbox", "allow-same-origin");
  document.body.appendChild(iframe);
  return iframe;
}

function getRenderabilityErrorMessage(
  diagnostics: HtmlDocumentDiagnostics | undefined,
): string | null {
  if (diagnostics?.likelyScriptShell) {
    return "This URL appears to rely on client-side JavaScript after load. In a static browser-only capture flow, the fetched HTML is mostly an empty app shell, so there is no real page content to render. Use pasted HTML or a server-rendered/CORS-enabled page instead.";
  }

  if (diagnostics?.appearsEmpty) {
    return "The fetched page does not contain enough static HTML content to render a meaningful preview. Try a simpler page, a same-origin document, or paste raw HTML instead.";
  }

  return null;
}

async function waitForImages(doc: Document, timeoutMs = 1400): Promise<void> {
  const images = [...doc.images].filter((image) => !image.complete);
  if (!images.length) {
    return;
  }

  await Promise.race([
    Promise.all(
      images.map(
        (image) =>
          // NOTE: `resolve` was passed to addEventListener directly in JS;
          // the arrow keeps the same effect while satisfying EventListener.
          new Promise<void>((resolve) => {
            image.addEventListener("load", () => resolve(), { once: true });
            image.addEventListener("error", () => resolve(), { once: true });
          }),
      ),
    ),
    wait(timeoutMs),
  ]);
}

function toAssetIssue(
  type: HtmlAssetIssueType,
  url: string,
  reason: string,
): HtmlAssetIssue {
  return { type, url, reason };
}

async function collectAssetIssues(
  doc: Document,
  timeoutMs = 1600,
): Promise<HtmlAssetIssue[]> {
  const issues: HtmlAssetIssue[] = [];
  const pendingAssets: Array<Promise<HtmlAssetIssue | null>> = [];

  [...doc.images].forEach((image) => {
    const url = image.currentSrc || image.src || "Image asset";

    if (image.complete) {
      if (!image.naturalWidth) {
        issues.push(toAssetIssue("image", url, "failed"));
      }
      return;
    }

    pendingAssets.push(
      Promise.race([
        new Promise<HtmlAssetIssue | null>((resolve) => {
          image.addEventListener("load", () => resolve(null), { once: true });
          image.addEventListener(
            "error",
            () => resolve(toAssetIssue("image", url, "failed")),
            { once: true },
          );
        }),
        wait(timeoutMs).then(() => toAssetIssue("image", url, "timeout")),
      ]),
    );
  });

  [...doc.querySelectorAll<HTMLLinkElement>("link[rel~='stylesheet']")].forEach(
    (link) => {
      const url = link.href || "Stylesheet asset";

      if (link.sheet) {
        return;
      }

      pendingAssets.push(
        Promise.race([
          new Promise<HtmlAssetIssue | null>((resolve) => {
            link.addEventListener("load", () => resolve(null), { once: true });
            link.addEventListener(
              "error",
              () => resolve(toAssetIssue("stylesheet", url, "failed")),
              { once: true },
            );
          }),
          wait(timeoutMs).then(() => toAssetIssue("stylesheet", url, "timeout")),
        ]),
      );
    },
  );

  const settled = await Promise.all(pendingAssets);
  settled.forEach((entry) => {
    if (entry) {
      issues.push(entry);
    }
  });

  return issues;
}

async function mountDocument(
  iframe: HTMLIFrameElement,
  htmlDocument: string,
): Promise<Document> {
  // NOTE (behavior freeze): contentDocument is non-null for the same-origin
  // hidden iframe above; the original dereferenced it unchecked.
  const doc = iframe.contentDocument!;
  doc.open();
  doc.write(htmlDocument);
  doc.close();
  await new Promise<void>((resolve) => {
    // "interactive" means the written markup is fully parsed; html2canvas
    // clones this document, so resolving before that captures the presentation
    // background with no content in it. The old barrier was a fixed 80 ms,
    // which only held while the main thread was idle.
    if (doc.readyState !== "loading") {
      resolve();
      return;
    }
    const finish = () => resolve();
    doc.addEventListener("DOMContentLoaded", finish, { once: true });
    iframe.addEventListener("load", finish, { once: true });
    // Bounded so a frame that never reports cannot stall the capture; a
    // document still parsing after this is not going to get better.
    setTimeout(finish, 2_000);
  });
  return doc;
}

export async function renderMarkupToSandbox(
  markup: string,
  options: HtmlRenderOptions,
): Promise<HtmlSandboxSession> {
  const iframe = createHiddenIframe(options.width, options.height);

  try {
    const htmlDocument = buildMarkupDocument(markup, options);
    const doc = await mountDocument(iframe, htmlDocument);
    await wait(options.delay || 120);
    await waitForImages(doc);
    const assetIssues = await collectAssetIssues(doc);
    return { iframe, doc, sourceType: "markup", assetIssues };
  } catch (error) {
    iframe.remove();
    throw error;
  }
}

export async function renderFetchedUrlToSandbox(
  url: string,
  options: HtmlRenderOptions,
): Promise<HtmlSandboxSession> {
  const iframe = createHiddenIframe(options.width, options.height);

  try {
    const fetched = await fetchUrlMarkup(url);
    const parsed = buildFetchedHtmlDocument(fetched.html, fetched.url);
    const renderabilityError = getRenderabilityErrorMessage(parsed.diagnostics);
    if (renderabilityError) {
      throw new Error(renderabilityError);
    }

    const htmlDocument = parsed.htmlDocument;
    const doc = await mountDocument(iframe, htmlDocument);
    await wait(options.delay || 160);
    await waitForImages(doc, 1800);
    const assetIssues = await collectAssetIssues(doc, 2200);
    return {
      diagnostics: parsed.diagnostics,
      iframe,
      doc,
      assetIssues,
      fetchedUrl: fetched.url,
      sourceType: "url",
    };
  } catch (error) {
    iframe.remove();
    throw error;
  }
}

export async function renderHtmlMarkupCapture(
  markup: string,
  options: HtmlRenderOptions,
): Promise<HtmlCaptureResult> {
  const sandbox = await renderMarkupToSandbox(markup, options);

  try {
    const capture = await captureSandboxDocument(sandbox.doc, options);
    return {
      ...capture,
      assetIssues: sandbox.assetIssues || [],
      sourceType: sandbox.sourceType,
    };
  } finally {
    sandbox.iframe.remove();
  }
}

export async function renderUrlCapture(
  url: string,
  options: HtmlRenderOptions,
): Promise<HtmlCaptureResult> {
  const sandbox = await renderFetchedUrlToSandbox(url, options);

  try {
    const capture = await captureSandboxDocument(sandbox.doc, options);
    return {
      ...capture,
      assetIssues: sandbox.assetIssues || [],
      fetchedUrl: sandbox.fetchedUrl,
      sourceType: sandbox.sourceType,
    };
  } finally {
    sandbox.iframe.remove();
  }
}
