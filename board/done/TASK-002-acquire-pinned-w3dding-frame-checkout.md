---
id: TASK-002
title: Acquire the pinned w3dding-frame checkout
priority: high
created: 2026-11-27
depends_on: []
labels: [P0, E0.1, source, blocker]
---

# Goal

Acquire a local, reproducible w3dding-frame checkout for complete source, license, history and test inspection before code migration work.

# Context

The inspected GitHub `main` commit is `d8b3e3f387aa380431d4b71f8275c912f1cbf0e8`. The checkout was acquired locally at this exact revision; see the [reference report](../../docs/research/REFERENCES.md).

# Scope

- Clone `https://github.com/cenzwong/w3dding-frame.git` into ignored `reference/w3dding-frame`.
- Check out the pinned commit and record `git rev-parse HEAD`, status, license, all tests and source/ADR/board inventory.
- Do not alter or push to the upstream repository.

# Acceptance Criteria

- [x] Local checkout HEAD equals the pinned commit and has no local modifications.
- [x] License status, complete source/test/decision/task inventory and available verification commands are recorded in the reference report, including explicit absence of a declared license.
- [x] Checkout remains ignored and is not staged or committed.

# Implementation Notes

Acquired `reference/w3dding-frame` at `d8b3e3f387aa380431d4b71f8275c912f1cbf0e8`; clean checkout, ignored by root `.gitignore`. The 20-file tree has no license file or package license field, no test suite/script, ADRs, or board. `npm ci` completed; `npm run lint` failed because ESLint 10 has no flat config; `npm run build` passed. Exact environment and limits are in `docs/research/REFERENCES.md`.

# Validation

Acquisition checks run: `git rev-parse HEAD`, `git status --short`, `git ls-tree -r --name-only HEAD`, and `git check-ignore -v reference/w3dding-frame`; baseline checks: `npm ci`, `npm run lint`, and `npm run build`. No test command exists. Code copying remains prohibited until the author records project-specific reuse permission or license terms.

# Remaining reuse blocker

The repository has no declared license. Its author has identified themself, but has not yet recorded project-specific reuse permission or terms. Do not copy or adapt its source until that decision is recorded; track it in TASK-031. Source inspection and acquisition are complete.
