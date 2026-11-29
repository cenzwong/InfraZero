---
id: TASK-021
title: Verify packed artifacts in a clean browser consumer
priority: high
created: 2026-11-27
depends_on: [TASK-020, TASK-034]
labels: [P4, E4.1, packaging, release]
---

# Goal

Prove an application outside the InfraZero workspace can install and use the built browser library artifacts.

# Context

Handoff sections 25–26 require explicit exports, ESM/types, no workspace-only references and clean consumer smoke tests. Package publication is not authorized by this ticket.

# Scope

- Build/pack local tarballs and install into a temporary clean browser project.
- Check public exports, declarations, dependency metadata, tree-shaking and browser bundle contents.
- Extend and rerun TASK-034’s smoke harness against the final public exports. Document package runtime support.

# Acceptance Criteria

- [x] Clean external consumer installs local packed artifacts and builds and runs the authenticated Remote Calculator path without workspace aliases.
- [x] Browser output excludes Node/Bare/Holepunch-only modules and no package export points to workspace source.
- [x] Types and ESM exports resolve from the packed artifact.
- [x] No package is published and no external repository is created.

# Implementation Notes

Public package names remain provisional until namespace checks are separately approved. Added `sideEffects: false` to the package manifest so browser bundlers may remove unused exports; inspected source modules to confirm import-time work is limited to internal constants/encoders and no module registers external listeners or patches globals. No runtime API changed.

The final packed tarball was `infrazero-0.1.0.tgz`, SHA-256 `3ee54bcf28d6c476c7052aa529daaa5bd0986f7312eac0cb3b231c7a6a4423ee` (54 archive entries). The tarball exposes only `./dist/index.js` and `./dist/index.d.ts`; it has no production dependencies. The offline consumer installed only the local tarball. Browser runtime evidence is limited to Chrome 156, two contexts on one host, manual SDP and `iceServers: []`.

# Validation

**Validation (2026-11-28):**

- Toolchain: mise selected Node.js `v26.13.1` and pnpm `12.23.0`; package build used TypeScript `6.0.3`; browser bundling used esbuild `0.28.2`; browser was Chrome `156`. mise emitted permission warnings for a global remote-version cache write; the pinned tools still resolved and the listed commands completed.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm format:check` — PASS.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm build` — PASS.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm pack --pack-destination /private/tmp/infrazero-task021.aHRMil/final/artifacts` — PASS. Tarball SHA-256: `3ee54bcf28d6c476c7052aa529daaa5bd0986f7312eac0cb3b231c7a6a4423ee`. Inspected all 54 archive entries and packed manifest; ESM/type exports resolve inside `dist`, `sideEffects` is false, and there are no production dependencies.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm --dir /private/tmp/infrazero-task021.aHRMil/final/consumer add --offline --save-exact file:/private/tmp/infrazero-task021.aHRMil/final/artifacts/infrazero-0.1.0.tgz` — PASS. `pnpm list --prod --depth Infinity` showed only `infrazero@0.1.0`; no workspace alias, registry package or production dependency was installed.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- /Users/cenzwong/Projects/InfraZero/node_modules/.pnpm/typescript@6.0.3/node_modules/typescript/bin/tsc -p /private/tmp/infrazero-task021.aHRMil/final/consumer/tsconfig.consumer.json` — PASS. Strict TypeScript imported runtime and type exports through the packed package.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- node --input-type=module` import check from the consumer — PASS; 54 ESM exports resolved, including WebRTC, identity, pairing, RPC and events APIs.
- esbuild `--bundle --format=esm --tree-shaking=true` against the installed tarball — PASS. The Remote Calculator bundle was 107,319 bytes and omitted unused identity-store, lifecycle and transfer modules. A narrow `createInProcessTransportPair` import produced a 3,096-byte bundle retaining only the transport implementation; unused public modules were removed. Both bundles had no Node, Bare, Pear, Holepunch or workspace-path markers.
- Served the temporary consumer at `http://127.0.0.1:4175/` and exercised it in two Chrome 156 contexts — PASS. Authenticated pairing completed; guest RPC returned `20 + 22 = 42`; the subscribed result event arrived; owner execution count was 1; the unauthorized method was rejected and protected execution count stayed 0. Same-host manual SDP with `iceServers: []` connected in 3.04 seconds.
- No package was published and no external repository was created. No cross-network, second-device or non-Chrome packed-consumer matrix was run.

The clean consumer was assembled under `/private/tmp/infrazero-task021.aHRMil/final/consumer`; the tarball and bundler metadata are under `/private/tmp/infrazero-task021.aHRMil/final/artifacts` and `consumer/`. These are local validation artifacts, not committed package sources.
