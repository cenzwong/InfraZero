---
id: TASK-063
title: Adopt InfraZero.js project and library identity
priority: high
created: 2026-12-08
depends_on: [TASK-054]
labels: [P1, naming, package, documentation]
---

# Goal

Give the existing browser library a consistent InfraZero.js identity while preserving InfraZero as the broader project vision, the current implementation, and Git history.

# Context

The owner’s 2026-12-08 “InfraZero.js — Project Renaming and Branding Handoff” defines the project, library, repository, package, Pages URL, and intended public naming. It supersedes TASK-054’s earlier package-name choice. The package remains private and must not be published or registered as part of this task. The target package names were checked with `npm view` on 2026-12-08 and rechecked on 2026-12-10; the registry returned E404 for `infrazero`, `infrazero.js`, and `@infrazero/core` both times.

References: `handoff.md`, TASK-054, and [ADR-008](../../docs/decisions/ADR-008-package-release-versioning.md).

# Scope

- Rename the existing GitHub repository in place to `cenzwong/infrazero.js`, then update the local `origin` URL and verify the same repository history and branches remain.
- Update root package metadata for `infrazero`, preserving version, private status, license, dependencies, ESM exports, and toolchain.
- Update the README opening and package guidance to distinguish InfraZero from InfraZero.js, describe only implemented capabilities, and preserve existing screenshots.
- Update current repository links and static-hosting guidance. Keep relative demo assets compatible with `/infrazero.js/`; do not enable a Pages deployment workflow or publish anything.
- Preserve prior uncommitted work and historical evidence that records an old URL as observed at that time.

# Acceptance Criteria

- [x] The existing GitHub repository is renamed in place; its default branch, branches, and commit history remain intact, and local `origin` points to `https://github.com/cenzwong/infrazero.js.git`.
- [x] npm registry results are recorded distinctly from network errors; `infrazero` is used in the manifest only if unregistered, and no package is published or reserved.
- [x] Package metadata links to the intended repository, target Pages URL, and issue tracker without changing its version, privacy, API, module format, or dependencies.
- [x] README starts with the requested InfraZero.js heading, tagline, and description; supported and planned functionality are distinguishable and existing images remain.
- [x] Existing examples remain static and relative-path compatible with repository-based hosting; no deployment is enabled or published.
- [x] Requested lint, typecheck, tests, build, package dry-run, metadata/link checks, board checks, and obsolete-current-URL search have exact outcomes recorded.

# Implementation Notes

The owner handoff selects `infrazero` as the single package name and `cenzwong/infrazero.js` as the existing repository's new name. The npm registry returned E404 for all three requested names on both 2026-12-08 and 2026-12-10; none was reserved or published. `package.json` now uses `infrazero` and points to the requested repository, Pages URL, and issue tracker. Its version (`0.1.0`), `private: true`, MIT license, ESM entry points, dependency set, and module format are unchanged; the root pnpm lock importer contains no package-name field and remained unchanged after frozen-lockfile installation.

The README and examples use InfraZero.js for the library while retaining InfraZero for the project vision. README screenshots and the existing function-based API remain intact; no `InfraZero` class was added. A root static landing page links to existing demos with relative paths. There is no GitHub Pages deployment workflow, and no deployment was enabled.

GitHub confirms the existing public repository was renamed in place: it remains repository ID `1473515416`, now `cenzwong/infrazero.js`, with default branch `main`. The `main` and `release/browser-validation-candidate` branches remain present. The latest main commit is `21f38936349a3e3e836f732a95c8733da6735f76`, PR #1's successful merge of candidate head `7adac9a7f05b5fde63ffd2f94bf0f323208ad78c`; the original main commit `f2a2b20f02bc1cebec6b81358ca4b95815219a98` and candidate commit remain readable under the renamed repository. Local `origin` now points to `https://github.com/cenzwong/infrazero.js.git`. `git ls-remote` could not resolve `github.com` in this shell, so remote branch and history evidence was checked with the connected GitHub API. Historical package-artifact names and the prior Pages 404 URL remain in their original evidence records.

# Validation

- `mise exec -- npm view infrazero --json`: E404, package not found; registry was reachable. `mise exec -- npm view infrazero.js --json` and `mise exec -- npm view @infrazero/core --json` also returned E404. No package was reserved or published.
- Rechecked the three names on 2026-12-10; each request reached `registry.npmjs.org` and returned E404. No package was reserved or published.
- `mise exec -- pnpm install --frozen-lockfile --store-dir=/private/tmp/infrazero-pnpm-store`: passed; lockfile unchanged.
- `mise exec -- pnpm --store-dir=/private/tmp/infrazero-pnpm-store check`: passed formatting, typecheck, TypeScript build, and 21 Vitest files / 142 tests. Lint completed with three informational `useTemplate` notices in existing Unkernel spike HTML.
- PR #1 pull-request CI for head `7adac9a7f05b5fde63ffd2f94bf0f323208ad78c` completed successfully; PR #1 merged into `main` on 2026-12-08 at merge commit `21f38936349a3e3e836f732a95c8733da6735f76`. This merge contains the pre-existing committed candidate only; current working-tree branding edits were not committed or included.
- PR #2 identity PR head `7804e869a053f349a850ded62d7b3314d3c7c408` initially had one failure in the unchanged `bounds identity churn and evicts idle token buckets` test (141/142 passed). The targeted local `vitest run tests/resource-budget.test.ts` passed 10/10, and rerunning GitHub Actions run `48560094775` succeeded without a code change. PR #2 merged to `main` on 2026-12-10 at `46a23b2de295198801f9cfc334937f2db861fbb7`.
- `NPM_CONFIG_CACHE=/private/tmp/infrazero-npm-cache mise exec -- npm pack --dry-run --json`: passed for `infrazero@0.1.0`, 72 entries, 417,304 unpacked bytes. The initial default-cache attempt failed with `EPERM` because the existing npm cache contains root-owned files; no global cache ownership change was made.
- Package metadata assertions passed. Board front matter, dependencies and DAG passed (63 tasks: 14 backlog, 0 ready, 0 in progress, 6 blocked, 43 done). All 394 local Markdown links resolved. The six landing-page demo links resolve beneath `/infrazero.js/`; four example HTML pages and ten relative JS imports resolve to local files. `git diff --check` passed.
- `rg` found no obsolete GitHub repository URL. The old Pages path remains only in TASK-055 as historical 404 evidence; old scoped package names remain only in dated release/artifact records and this ADR's supersession note.
- The same-repository GitHub rename and local `origin` update are complete. GitHub confirms the original repository ID, default branch, surviving branches, current main merge commit, and preserved candidate history. Pages remains unconfigured/unpublished; no deployment was enabled.
