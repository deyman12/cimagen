import { normalizeUrlInput } from "./htmlHelpers.js";

/**
 * html-to-image URL fetching, migrated from the former
 * src/utils/html-to-image/htmlFetcher.js (types added). The input gate is NOT
 * frozen: B16 made it judge the scheme on the raw input and B20 made it decide
 * the address shape before the prefixer can invent a hostname. Both are
 * deliberate behaviour changes, pinned by `tests/tools/html-to-image.spec.ts`.
 */

export type HtmlFetchedMarkup = {
  html: string;
  url: string;
};

// The app's own wording for an address this tool cannot request. Kept distinct
// from SCHEME_MESSAGE: the gate that produces it is about the *shape* of an
// http(s) address, not about a foreign scheme.
const INCOMPLETE_ADDRESS =
  "Enter a complete web address, such as https://example.com/page.";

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

  const normalized = normalizeHttpAddress(trimmed);

  let target: URL;
  try {
    target = new URL(normalized, window.location.href);
  } catch {
    // V8's own text ("Failed to construct 'URL': Invalid URL") used to surface
    // in the tool's banner; the parse failure is the app's, so its message is
    // too. Nothing is fetched: the throw happens before the request.
    throw new Error(INCOMPLETE_ADDRESS);
  }
  if (!/^https?:$/i.test(target.protocol)) {
    throw new Error("Only http and https URLs are supported.");
  }

  return target.toString();
}

/** Decide the address to request, from the raw input. Exported so the shape
 *  decision can be pinned without a browser: which host `new URL` invents from
 *  a malformed address depends on the *base*, and the app's base differs
 *  between the http preview and the https deployment.
 *
 *  `http:`/`https:` are only complete when `//` introduces the authority.
 *  Measured at the browser: `https:\host\path` failed `normalizeUrlInput`'s
 *  `^https?:\/\//` test, so `https://` was prefixed onto it and WHATWG read the
 *  *typed scheme* as the hostname — the app fetched `https://https/host/path`
 *  and painted the answer. A leading backslash is the same misread without a
 *  scheme: `\\host\share` became a request to host `host`, so a Windows path is
 *  refused instead of looked up.
 *
 *  The one-slash form is not refused but repaired, because what it means depends
 *  on where the app is served from, and neither reading is the address the user
 *  meant. Measured over Node 22.14 (ada 2.9.2) and Chromium, which agree:
 *  against an http base `https:/host/path` resolves to host `host`; against an
 *  https base it resolves to a *same-origin path* `/host/path`. So on GitHub
 *  Pages the unprefixed input would fetch the app's own 404, and the repair to
 *  `https://host/path` is what makes the typed host the typed host. The local
 *  http preview cannot observe that difference, which is why this branch is
 *  pinned by `tests/unit/html-address-gate.test.ts` rather than by a browser
 *  arm alone. */
export function normalizeHttpAddress(value: string): string {
  if (value.startsWith("\\")) {
    throw new Error(INCOMPLETE_ADDRESS);
  }

  const match = /^(https?):(.*)$/i.exec(value);
  if (!match) {
    return normalizeUrlInput(value);
  }

  const scheme = (match[1] ?? "").toLowerCase();
  const rest = match[2] ?? "";
  if (rest.startsWith("//")) {
    return value;
  }

  if (rest.startsWith("/")) {
    return `${scheme}://${rest.slice(1)}`;
  }

  throw new Error(INCOMPLETE_ADDRESS);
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
