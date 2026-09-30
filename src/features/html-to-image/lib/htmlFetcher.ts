import { normalizeUrlInput } from "./htmlHelpers.js";

/**
 * html-to-image URL fetching. Behavior frozen from the former
 * src/utils/html-to-image/htmlFetcher.js; only types added.
 */

export type HtmlFetchedMarkup = {
  html: string;
  url: string;
};

// SEC-004: fetch target is restricted to http/https here; document-embedded
// URLs are allowlisted in htmlParser.ts (absolutizeUrl).
export function validateFetchUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("Enter a URL to render.");
  }

  // normalizeUrlInput prefixes `https://` onto anything it does not recognise,
  // so the scheme has to be judged on the raw input: after normalisation
  // `ftp://host/` *is* an https URL (`https://ftp//host/`) and gets fetched.
  if (claimsNonHttpScheme(trimmed)) {
    throw new Error("Only http and https URLs are supported.");
  }

  const normalized = normalizeUrlInput(trimmed);
  const target = new URL(normalized, window.location.href);
  if (!/^https?:$/i.test(target.protocol)) {
    throw new Error("Only http and https URLs are supported.");
  }

  return target.toString();
}

/** Before a scheme is added, `host:8080/page` and `scheme:rest` are the same
 *  shape (RFC 3986 §4.2). Both forms were measured at `56477bb`: the first
 *  fetches fine, so a numeric remainder or a dotted candidate is a host. */
function claimsNonHttpScheme(value: string): boolean {
  const match = /^([a-z][a-z0-9+.-]*):(.*)$/i.exec(value);
  if (!match) {
    return false;
  }

  const scheme = (match[1] ?? "").toLowerCase();
  const rest = match[2] ?? "";
  if (scheme === "http" || scheme === "https") {
    return false;
  }

  return !/^\d/.test(rest) && !scheme.includes(".");
}

export async function fetchUrlMarkup(
  inputUrl: string,
): Promise<HtmlFetchedMarkup> {
  const url = validateFetchUrl(inputUrl);

  let response: Response | undefined;
  try {
    response = await fetch(url, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      headers: {
        Accept: "text/html,application/xhtml+xml",
      },
    });
  } catch {
    throw new Error(
      "This URL could not be fetched from the browser. Many external sites block client-side HTML capture with CORS restrictions. Use a CORS-enabled page, same-origin URL, or paste raw HTML instead.",
    );
  }

  // NOTE: the catch above always rethrows, so `response` is settled here.
  if (!response!.ok) {
    throw new Error(`Failed to fetch page HTML (${response!.status}).`);
  }

  const html = await response!.text();
  if (!html.trim()) {
    throw new Error("Fetched URL returned an empty HTML document.");
  }

  return {
    html,
    url: response!.url || url,
  };
}
