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
- **The app shell is precached by a service worker.** A generated worker
  (`scripts/generateServiceWorker.js`, written into the build) stores every
  route's entry document, the whole JS/CSS bundle and the fonts the shell
  uses in its own Cache Storage namespace (`cimagen-shell-…`) — separate
  from the model vault's, and the two never evict each other. A repeat visit
  therefore loads with the network off. Navigations are network-first, so
  an online visit always gets the current deployment and the cache is only
  the offline fallback; a new deployment's cache replaces the old one
  whole. What is still missing is a web app manifest: the site is not
  installable, and nothing here changes that.

## Consent, and what it costs an offline run

A download is approved once per browsing session, and how much that asks of
the network depends on whether the app can see the bytes:

- A tool whose files the vault can be checked against (face blur, background
  remover, background blur, passport photo maker, image upscaler) loads
  silently once those files are on the device — no dialog, no request, even
  in a fresh session. The passport photo maker and the background blur hold
  no files of their own: each runs the background remover's segmentation
  model, so the bytes they need are the ones that tool already confirmed.
- A tool whose files are fetched from inside a Worker scope, where the app
  cannot see or store them (OCR Reader), asks again every session and needs
  the browser's HTTP cache to work without network at all.

## Per-tool network needs

Most tools make zero third-party requests: all libraries, fonts,
and same-origin assets ship with the site or are bundled by Vite. The
MediaPipe tools are not exceptions either — their WASM runtime and their
weights are same-origin files that enter the vault when you confirm them.
The passport photo maker and the background blur are two of them by reuse
rather than by shipment: each runs the background remover's model through
the same loader, so neither adds a request of its own. Only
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

Real offline support for the shell has landed: a generated service worker
precaches it, so a repeat visit works with the network off (see the first
section). Four of the parts that used to be on that list are now in: model
bytes are acquired lazily and kept in Cache Storage instead of being pulled
into the JavaScript bundle, the upscaler's weights arrive through an
app-controlled, consented channel rather than a hidden one, tesseract's
worker, core and language packs are re-hosted same-origin — which took
third-party script execution out of the OCR path (the worker still fetches
those bytes inside its own scope, so their presence stays unseeable and
their consent stays per session) — and the shell itself is precached. What
is left: a web app manifest, if installability is ever wanted.
