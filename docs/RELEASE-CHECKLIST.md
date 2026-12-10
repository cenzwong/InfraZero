# Browser release candidate checklist

This checklist is the local M5 gate. It does not authorize publication, deployment, creation of an external repository, or upstream changes. Current status is **not ready for release**.

## Evidence completed

- [x] Mise-managed Node.js `26.13.1` and pnpm `12.23.0` are used locally and in CI.
- [x] `mise exec -- pnpm check` passes: format, lint, typecheck, TypeScript build and 19 Vitest files / 127 tests (2026-11-28, including TASK-046 budget and authorization regressions).
- [x] A clean consumer installed the local packed artifact offline; ESM exports and strict TypeScript declarations resolved.
- [x] Browser bundle analysis confirmed unused exports are tree-shaken and the tested bundles contain no Node, Bare, Pear, Holepunch or workspace-path markers.
- [x] The final packed Remote Calculator passed authenticated pairing, RPC and event delivery in two Chrome Canary `160.0.8189.0` contexts and two Safari `27.0.1` contexts from a local static server; exact topology, artifact digest and limits are in [the browser matrix](BROWSER-MATRIX.md).
- [x] Browser runtime scope and known evidence limits are documented in [README](../README.md), [compatibility policy](COMPATIBILITY.md), and [the matrix](BROWSER-MATRIX.md).
- [x] `CHANGELOG.md` exists and records the unpublished development state.

## Open release gates

- [x] Limit the current browser candidate to the named manual-signaling workflow in `examples/remote-calculator`; the final packed artifact passed locally without a signaling service. Trystero and PeerJS remain deferred and no default service is selected.
- [ ] Complete direct-WebRTC security/browser acceptance and decide ADR-007. TASK-043 resolved the packed Safari pairing defect with active-SDP/live-certificate binding, but the independent security, lifecycle, stable-browser and connectivity gates remain open. Chrome Stable passed the workspace lifecycle harness. Its packed-consumer run remains open.
- [ ] Complete the independent security review. The current code/documentation review is not independent sign-off. See [security review findings](SECURITY-REVIEW.md).
- [x] Complete the SR-03 authorization linearization/cooperative-cancellation contract and asynchronous-handler regressions (TASK-044); retain the irreversible-side-effect and no-rollback boundary in the API/docs.
- [x] Complete finite per-identity/runtime-instance budget implementation and scoped lifecycle/resource validation with bounded in-memory state and no mandatory service (TASK-046). Defaults remain workload-unvalidated and require release review.
- [x] Implement provider-neutral discovery/signaling/ICE/lifecycle interfaces; manually exchanged SDP remains available and no centralized service is mandatory (TASK-047). Real provider and network evidence remains open below.
- [x] Evaluate Trystero and PeerJS (TASK-048/049). Both were deferred; no provider is yet approved.
- [ ] Validate a selected application-usable configuration across physical devices/different networks, including a direct-connect failure/relay case, before general connectivity claims (TASK-052). The private container rehearsal passed direct operation, expected failure when direct candidates were suppressed without TURN, and TURN relay selection on both WebRTC legs.
- [ ] Complete identity/channel-binding lifecycle regressions, sensitive-data contract tests and independent security review (TASK-050/051/053). TASK-050 passed local Safari 27.0.1 and Chrome Stable 158.0.8127.89 lifecycle harnesses with runtime-local budgets enabled. External independent review is still required. ADR-007 remains proposed until its evidence and independent-review criteria pass.
- [ ] Record the bounded stable Chrome/Safari browser support claim and exact environment; do not imply cross-network, TURN, physical-device or second-device coverage until those cases pass.
- [x] The 2026-12-08 identity handoff selects `infrazero@0.1.0` under the previously approved MIT, SemVer/changelog, and no-preview policy. The registry returned E404 for `infrazero` on 2026-12-10; the package remains private and publication is gated.
- [ ] Approve the proposed versioning and rollback policy in [ADR-008](decisions/ADR-008-package-release-versioning.md), then verify a rollback rehearsal for any authorized deployment target.
- [ ] Run the complete release-candidate matrix against the exact release candidate revision after the open gates above close.

## Versioning and rollback plan

The owner selected `0.1.0` as the first public version. The current package remains private pending M5 and publication authorization. Each authorized candidate must record its source revision, lockfile, tool versions, changelog entry, package tarball SHA-256, and browser matrix. Never overwrite a candidate artifact; corrections require a new version and a new verification record.

For an authorized static deployment, retain the prior known-good artifact and deploy revision. Roll back by restoring that exact prior artifact/revision, then verify the advertised smoke flow. For a package registry, the exact deprecation or withdrawal procedure remains unreviewed for npm; do not publish as part of this task. No deployment or rollback has been executed.

## Go / no-go

**Current decision: no-go for publication or deployment.** The local package/static-consumer smoke is useful M5 evidence, but signaling, security sign-off, the advertised browser matrix and the npm rollback procedure remain open.

The release owner declined a restricted experimental developer preview.
