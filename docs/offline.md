# Offline — Honest Expectations

## The two different claims

**Privacy claim (holds completely):** CimaGen processes all image data
client-side. Your files are never uploaded to any server. Decoding,
rendering, export — everything happens in the browser tab.

**Offline claim (split in two, and the split is the honest part):**

- **Model bytes are app-persisted.** A model you confirmed is stored by
  CimaGen itself in a Cache Storage vault (`src/shared/model/modelVault.ts`)
  with its own size ledger, and is served from that vault with **no network
  request at all** — not "probably cached", on a device that holds every
  model. What is there, what it weighs and what you can delete is on
  `/storage-model`. The app also never asks the browser to keep those bytes
  on its own; that is a button on the same page.
- **The app shell is still cache luck.** There is no service worker and no
  web app manifest, so the HTML, JS, CSS and fonts a visit needs are present
  only because the HTTP cache has not evicted them. A cache-bypassing reload
  breaks the *page* even on a device holding every model file. Treat the
  shell as accidental, not guaranteed.

## Consent, and what it costs an offline run

A download is approved once per browsing session, and how much that asks of
the network depends on whether the app can see the bytes:

- A tool whose files the vault can be checked against (face blur, background
  remover, image upscaler) loads silently once those files are on the device
  — no dialog, no request, even in a fresh session.
- A tool whose files are fetched from inside a Worker scope, where the app
  cannot see or store them (OCR Reader), asks again every session and needs
  the browser's HTTP cache to work without network at all.

## Per-tool network needs

Most tools make zero third-party requests: all libraries, fonts,
and same-origin assets ship with the site or are bundled by Vite. The two
MediaPipe tools are not exceptions either — their WASM runtime and their
weights are same-origin files that enter the vault when you confirm them. Only
the WASM *loader* is different: it arrives through a `<script src>` tag, so it
is served from the browser's HTTP cache instead of the vault. Same-origin
either way, so no third party is involved. OCR Reader belongs to this group
now too: its worker, core and language packs ship with the site, so no third
party is involved in its bytes either — it stays in the table below only
because the worker fetches them in its own scope, which the app cannot see
into or store from.

The exceptions, at first run:

| Tool | What it fetches | When |
|------|-----------------|------|
| Image Upscaler | enhanced-detail model weights from jsDelivr CDN | after you confirm the dialog naming those bytes and their host; afterwards they come from the vault, and a reload needs no network |
| OCR Reader | tesseract worker/core + traineddata, shipped with the site | every session, after you confirm — the fetch happens inside the worker, so CimaGen can neither store nor serve those bytes itself; the bytes are first-party, so no third-party host or script is involved |
| Metadata Viewer | OpenStreetMap tiles | **only after explicit "Show map" consent** — tiles leak both the image's GPS coordinates and the visitor's IP, so the map is consent-gated |
| HTML to Image | arbitrary URLs | only because the user asked it to render them |

Confirming a download is still an outbound request to a third-party host, and
the dialog names that host. Nothing in the consent path uploads image data:
the privacy claim above is unaffected by every row of this table.

## Roadmap

Real offline support for the shell — a service worker that precaches it, so a
visit works with the network off — is a known, tracked improvement and is not
part of the v2.x guarantee today. Three of the parts that used to be on that
list have landed: model bytes are now acquired lazily and kept in Cache
Storage instead of being pulled into the JavaScript bundle, the upscaler's
weights arrive through an app-controlled, consented channel rather than a
hidden one, and tesseract's worker, core and language packs are re-hosted
same-origin — which took third-party script execution out of the OCR path
(the worker still fetches those bytes inside its own scope, so their
presence stays unseeable and their consent stays per session). What is left:
the service worker itself.
