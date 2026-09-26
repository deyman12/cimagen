# Offline — Honest Expectations

## The two different claims

**Privacy claim (holds completely):** CimaGen processes all image data
client-side. Your files are never uploaded to any server. Decoding,
rendering, export — everything happens in the browser tab.

**Offline claim (much weaker):** the app has *no* offline infrastructure.
There is no service worker and no web app manifest. "Usable offline" today
means "the browser happened to still have the HTTP cache" — a
cache-bypassing reload or cache eviction breaks it. Treat offline use as
accidental, not guaranteed.

## Per-tool network needs

Most tools (25 of 29) make zero third-party requests: all libraries, fonts,
and same-origin assets ship with the site or are bundled by Vite.

The exceptions, at first run:

| Tool | What it fetches | When |
|------|-----------------|------|
| Image Upscaler | enhanced-detail model weights from jsDelivr CDN | only when an enhanced mode is used |
| OCR Reader | tesseract worker/core + traineddata from CDN | on every OCR run |
| Metadata Viewer | OpenStreetMap tiles | **only after explicit "Show map" consent** — tiles leak both the image's GPS coordinates and the visitor's IP, so the map is consent-gated |
| HTML to Image | arbitrary URLs | only because the user asked it to render them |

Once CDN assets are cached by the browser, the same session (and often
later sessions) may work without network — but again, that is cache luck,
not a feature.

## Roadmap

Real offline support — a service worker that precaches the app shell, plus
model/OCR data served as ordinary hashed static files (acquired lazily and
kept in Cache Storage, not pulled into the JavaScript bundle) instead of
CDN fetches — is a known, tracked improvement. It is not part of the v2.x
guarantee today.
