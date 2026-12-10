# Deployment

CimaGen is a fully static site hosted on GitHub Pages under the
`/cimagen/` base path:
[https://motebaya.github.io/cimagen/](https://motebaya.github.io/cimagen/).
There is no application server; the deployed artifact is `dist/`.

## Pipeline

Two workflows divide the work:

- `.github/workflows/ci.yml` runs on every pull request and every push to
  `main` (and via manual dispatch): `npm ci` on Node 22, `npm run lint`,
  `npm run typecheck`, `npm run build`, then the browser suite —
  `npx playwright install --with-deps chromium`, then `npm test` against the
  built `dist/`, with `PW_CHANNEL=""` so CI uses the bundled Chromium instead
  of a local system Chrome. A red CI run is a visible failed check on the
  commit or pull request; it does not block a deployment.
- `.github/workflows/deploy.yml` runs on push to `main` (and via manual
  dispatch) and only publishes: `npm ci` on Node 22, `npm run build` — the
  Vite production bundle, then `scripts/generateSEO.js` rewrites each route
  into a prerendered HTML stub (45 total: home + 43 tools + 1 surface) so
  crawlers and link-preview bots see static meta tags without executing the
  SPA — then `actions/upload-pages-artifact` from `./dist` and
  `actions/deploy-pages`.

Because the deploy workflow carries no quality gates, what lands on `main`
is what gets published; the CI workflow is where a red gate is seen.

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
