# Deployment

CimaGen is a fully static site hosted on GitHub Pages under the
`/cimagen/` base path:
[https://motebaya.github.io/cimagen/](https://motebaya.github.io/cimagen/).
There is no application server; the deployed artifact is `dist/`.

## Pipeline

`.github/workflows/deploy.yml` runs on push to `main` (and via manual
dispatch):

1. `npm ci` on Node 22
2. `npm run lint`
3. `npm run typecheck`
4. `npm run build` — Vite production bundle, then `scripts/generateSEO.js`
   rewrites each route into a prerendered HTML stub (34 total: home + 32 tools
   + 1 surface) so crawlers and link-preview bots see static meta tags without
   executing the SPA, and `scripts/generateServiceWorker.js` writes the
   app-shell service worker (`dist/sw.js`) from the finished tree
5. `npx playwright install --with-deps chromium`, then `npm test` — the browser
   suite against that `dist/`, with `PW_CHANNEL=""` so CI uses the bundled
   Chromium instead of a local system Chrome
6. `actions/upload-pages-artifact` from `./dist`, then `actions/deploy-pages`

A failing lint, typecheck, build or browser-suite step blocks deployment; the
artifact is never uploaded past a red gate.

## Static-hosting properties

- **Routing**: the SPA owns client-side routing; the prerendered stub per
  route serves bots. A GitHub Pages request for `/cimagen/<tool>/` resolves
  to that tool's generated `index.html`, which then boots the app shell.
- **Base path**: everything (assets, router) is built for `/cimagen/`;
  the app is not relocatable without changing `base` in `vite.config.js`
  and the asset prefixes used by the SEO script.
- **No credentials, no env**: the build requires no secrets. Nothing in the
  pipeline talks to an image backend because there is none.

## Verifying a deployment

After Pages finishes:

- open the live site and one or two tool routes directly (deep link, not
  in-app navigation)
- run `npm run build && npm run preview` locally and exercise the same routes
- confirm per-route chunks load lazily (each tool is its own JS chunk)

## Rollback

GitHub Pages deployments are per-commit; roll back by redeploying an
earlier `main` commit (workflow dispatch or revert + push). Releases are
tagged per [release-process.md](release-process.md).
