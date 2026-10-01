# Release Process

## Versioning

Semantic Versioning (`MAJOR.MINOR.PATCH`), tracked in `package.json`.

- **MAJOR** — breaking architectural or user-contract changes (route
  removals, incompatible data-format changes, generation transitions).
- **MINOR** — backward-compatible tool additions or feature work.
- **PATCH** — fixes and small compatible changes.

CimaGen **Gen 2** began at `2.0.0`: the TypeScript rewrite and architecture
recovery is a generation transition, not a patch release on top of Gen 1
(`1.x`).

`2.0.0` is still unreleased, so it is still the current version: work that lands
after the baseline is recorded in the `[2.0.0]` section of `CHANGELOG.md` under
**Since the baseline**, and the number in `package.json` does not move. A version
is chosen — and written into `package.json` and `CHANGELOG.md` together — at the
moment a release is actually cut, by the human owner. Bumping it because a phase
finished, or because the gates passed, would describe a release that did not
happen.

## Tags

Each release gets an annotated tag: `v2.0.0`, `v2.1.0`, `v2.1.1`, …

```bash
git tag -a v<X.Y.Z> -m "CimaGen vX.Y.Z — <one-line summary>"
```

Tags are pushed only when a release is actually being published — the repo
does not tag unreleased work, and code compiling is not a release trigger.

## Changelog

`CHANGELOG.md` at the repo root, newest first. Rules:

- only changes that actually happened in the released commits — no
  aspirational entries, no fabricated history;
- keep the section structure (`Added / Changed / Refactored / Performance /
  Security / Documentation / Removed / Migration Notes`), omitting empty
  sections;
- migration notes describe what a returning user or contributor must know
  (storage keys, file locations), not internal ceremony.

## GitHub Releases

Release descriptions summarize: version, major changes, notable architecture
changes, user-visible changes, migration notes, known limitations, and links
to the live site and `docs/`. The first Gen 2 release should state explicitly
that it marks an architectural generation transition.

A release is published when implementation and documentation are both
complete and the gates pass on the tagged commit — never solely because a
build succeeded.
