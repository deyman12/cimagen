# Contributing

## Ground rules

1. **The gates are the contract.** `npm run typecheck`, `npm run build`, and
   `npm run lint` must pass before a change is proposed; the Pages workflow
   enforces them. Lint must stay at 0 errors (the existing warning baseline
   should not grow without a stated reason).
2. **Behavior changes and refactors are separate commits.** A refactor
   should be demonstrably behavior-neutral; anything a user can notice
   (UI copy, defaults, network activity) rides in its own commit with the
   reason in the message.
3. **Latent bugs found mid-change are noted, not silently fixed.** Preserve
   the current behavior, add a `NOTE` comment, and let the fix be its own
   reviewed change.
4. **TypeScript strictness only goes up.** Work with `strict` and
   `noUncheckedIndexedAccess`; document any localized assertion or `!`
   in a comment explaining why the contract can't be modeled better.
   No new `any`.
5. **Claims stay honest.** Documentation, tool descriptions, and README text
   must describe what the code actually does (see
   [offline.md](offline.md) for the standard on privacy vs offline).

## Pull requests

- One logical change per PR; larger migrations go as reviewable commit
  series (the Gen 2 migration was committed wave by wave, each wave gated).
- Describe what was verified beyond the gates — for image tools that means
  actually running a representative flow (input → preview → process →
  export) against the built app, not just the dev server.
- Screenshots for UI changes.

## Commit style

Conventional-ish prefixes used by this repo:
`feat(<tool>):`, `fix(<tool>):`, `refactor(gen2):`, `docs:`, `chore:`.
Subject states what changed; body states why, what was frozen, and which
gates were run.

## What not to commit

- `audits/` — internal working notes (gitignored)
- `_legacy/` — local Gen 1 snapshot (gitignored)
- `dist/`, `node_modules/`, logs, editor state, anything containing secrets
  or credentials (a token in a git remote URL is already in the repo's
  config — never copy it into a file, commit, or message)

## Adding or changing a tool

See [development.md](development.md). Reuse the slice layout and the
`shared/` layer; a tool that needs another tool's code should lift the
contract into `shared/` deliberately, not import across feature slices.
