---
id: TASK-034
title: Smoke test the first packed browser library
priority: high
created: 2026-11-27
depends_on: [TASK-006]
labels: [P4, E4.1, packaging, browser]
---

# Goal

Catch packaging and browser dependency errors as soon as the transport slice can be consumed.

# Context

[Handoff section 26](../../handoff.md#26-implementation-roadmap) calls for early packaging smoke. TASK-006 provides a real transport export to exercise.

# Scope

- Run the package build and `pnpm pack` into a newly created temporary directory; record archive hash and file manifest.
- Install only the packed local tarball into a new consumer directory outside the monorepo, without a registry dependency. Typecheck and emit a small strict TypeScript browser consumer that imports `createInProcessTransportPair` and `TransportConnection` through the public package exports, sends a byte frame and checks the result.
- Serve that consumer and installed package locally, use a browser import map for the package name, and verify the consumer loads the packed ESM and exercises the API. The library is ESM and may retain relative ESM modules; inspect the complete emitted module graph for workspace-only paths and Node/native runtime imports.
- Record the repeatable commands and artifact inspection steps for TASK-021 to reuse.

# Acceptance Criteria

- [x] The clean consumer typechecks and exercises the packed transport API through public ESM and declaration exports in a real browser.
- [x] The tarball and full ESM module graph contain no workspace-only resolution or Node/native runtime dependency. The smoke command uses local artifacts only and can be repeated from a clean checkout.

# Implementation Notes

Keep distribution local and use the existing root package boundary. Do not add a runtime dependency or create another package for the smoke harness.

The packed root package exposes ESM modules with relative ESM imports. A strict TypeScript consumer was installed from the tarball into `/private/tmp/infrazero-package-smoke.gcC0qv/consumer`, compiled to browser ESM, and loaded with an import map. This verifies the browser module graph without adding a bundler solely for the smoke test. The package currently remains private (`"private": true`); this local smoke does not authorize or prove publication.

# Validation

Validation performed with mise-selected Node `26.13.1` and pnpm `12.23.0`:

- `mise exec -- pnpm build` — PASS.
- `mise exec -- pnpm pack --pack-destination /private/tmp/infrazero-package-smoke.gcC0qv` — PASS. Tarball: `infrazero-0.1.0.tgz`; SHA-256 `62b800e3b3d7cd61dc2541643389098e4134dcb36f66fab0ec456537ce2fee7e`. Archive contains `dist/index`, `protocol`, `transport` and `webrtc` ESM/declaration/source-map files, `package.json` and `README.md`.
- In the isolated consumer, `mise exec -- pnpm install --offline --ignore-scripts` — PASS; installed only the local `file:../infrazero-0.1.0.tgz` package, with no registry dependency.
- `mise exec -- pnpm exec tsc -p /private/tmp/infrazero-package-smoke.gcC0qv/consumer/tsconfig.json` — PASS; TypeScript resolved both public ESM and `TransportConnection` declaration exports.
- `rg -n -i 'node:|@pocketdb/|pocketdb|bare|pear|holepunch|/Users/cenzwong/Projects/InfraZero|workspace:' /private/tmp/infrazero-package-smoke.gcC0qv/consumer/node_modules/infrazero/dist` — no matches.
- Served the isolated consumer with `python3 -m http.server 4174 --bind 127.0.0.1` and opened `http://127.0.0.1:4174/index.html` in Chrome 156 — visible page state `result: PASS`; it received `[105, 110, 102, 114, 97]` through the packed public API. The initial automated wait used a whitespace-sensitive result predicate and timed out; a fresh snapshot of the same page showed PASS. Server logs confirmed the consumer and all packaged ESM modules returned HTTP 200; the browser also requested the optional favicon, which returned 404 and did not affect the application result.
- `mise exec -- pnpm check` — PASS after the smoke harness edits: format, lint, typecheck, 36 tests across 4 files, and package build.

This verifies local package contents and browser ESM loading only. No publication, CDN, clean-machine install or hosted CI run was performed. mise emitted its unrelated global pypi-plugin DNS warning while the pinned project commands succeeded.
