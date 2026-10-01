# CimaGen Documentation

Public engineering documentation for CimaGen, a static client-side image
processing toolkit (29 browser tools) built with React 19 and Vite 7 and
deployed to GitHub Pages.

| Document | Contents |
|----------|----------|
| [architecture.md](architecture.md) | Application structure, feature-slice layout, shared contracts, worker model |
| [development.md](development.md) | Local setup, scripts, quality gates, adding a new tool |
| [deployment.md](deployment.md) | Build pipeline, GitHub Pages workflow, SEO prerendering |
| [testing.md](testing.md) | Playwright browser suite: running it, fixtures, selector policy, coverage limits |
| [offline.md](offline.md) | What "offline" actually means today, per-tool network needs |
| [contributing.md](contributing.md) | Commit conventions, review expectations, change discipline |
| [release-process.md](release-process.md) | Semantic versioning, tags, changelog and release rules |

Project generation: **Gen 2**, at version `2.0.0` — the baseline, not a tagged
release. Gen 2 was an architecture-recovery and TypeScript-migration generation
of the Gen 1 codebase; see [CHANGELOG.md](../CHANGELOG.md) and
[release-process.md](release-process.md).

All image data is processed entirely in the browser. This documentation set
describes the implementation as it exists after Gen 2 — claims here are kept
conservative and match the code.
