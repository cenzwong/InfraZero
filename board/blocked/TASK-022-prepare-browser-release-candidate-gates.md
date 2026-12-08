---
id: TASK-022
title: Prepare browser release candidate and support evidence
priority: high
created: 2026-11-27
depends_on: [TASK-019, TASK-021, TASK-046, TASK-047, TASK-050, TASK-051, TASK-052, TASK-053, TASK-054]
labels: [P4, E4.2, release, docs, security]
---

# Goal

Prepare a browser release candidate with an evidence-backed API, compatibility, security and deployment support statement.

# Context

Handoff browser release gate requires clean package consumption, API docs, browser compatibility, static deployment and security review. A successful build does not prove physical-device or cross-network operation. PocketDB is a downstream WIP consumer that will refactor to use InfraZero; it is out of scope for and does not gate InfraZero's implementation or browser release (ADR-006).

# Scope

- Prepare API and setup documentation, the support matrix and known limitations.
- Run the browser matrix and security review. Serve the production example as static files in a secure context and verify the advertised peer flow across independent browser contexts as a deployment rehearsal. Run the release checklist.
- Record external signaling dependencies, browser lifecycle/storage limits and tested networks.
- Leave publication/deployment action for separately authorized release execution.

# Acceptance Criteria

- [ ] Every mandatory general-browser M5 gate has linked, reproducible passing evidence at the release candidate revision. A failed or unverified mandatory gate keeps this ticket blocked.
- [x] Browser/runtime compatibility matrix distinguishes tested, unsupported and untested combinations.
- [ ] SR-01 through SR-05 remediations have evidence and mandatory security/compatibility findings are independently reviewed. The reviewer records owners and rationale for any accepted residual risks; the implementing agent cannot self-certify.
- [ ] One application-usable provider configuration passes separate-device and different-network tests, including direct-connect failure/relay behavior; exact stable Chrome/Safari versions and ICE/STUN/TURN policy are recorded.
- [x] Release checklist and rollback/versioning plan are complete; nothing is published/deployed by this task.
- [ ] If a restricted experimental preview is approved, its disclosures/audience/rollback are separately recorded; it does not satisfy or bypass M5.

# Implementation Notes

The local release candidate remains **no-go**. Confirmed scope: `mise` manages the project toolchain (Node.js `26.13.1`, pnpm `12.23.0`); PocketDB source, tests and compatibility do not gate InfraZero. The final packed tarball is `/private/tmp/infrazero-release-final-with-changelog.5dawY9/artifacts/infrazero-0.1.0.tgz`, SHA-256 `4aa13c15b6fc3f6f9c037e20492855b6e74aec1a606c586d8f339379e84bb0ed`; it installed offline into a clean consumer and strict TypeScript plus ESM export resolution passed. Bundle sizes were 107,469 bytes for the Remote Calculator and 3,111 bytes for the narrow in-process import.

On 2026-11-28, the final packed consumer completed in two Chrome Canary `160.0.8189.0` tabs on macOS 27.0.1 (26A434), arm64, through localhost static serving. Using manual SDP and `iceServers: []`, invitation verification and authentication passed, RPC returned `42`, a subscribed event arrived, the unauthorized request was rejected, and owner protected-handler count remained `0`. The app stopwatch displayed 53.92 seconds from offer creation to connection, including manual SDP exchange and operator time; this is not a transport-latency measurement. This is same-host local browser evidence only.

The first packed Safari `27.0.1` attempt on macOS `27.0.1` (26A434), arm64, failed after the manual offer/answer exchange. TASK-043 reproduced and localized the failure to a required `RTCTransportStats.remoteCertificateId` field absent in Safari's stats response. It changed the implementation to compare the connected DTLS remote certificate against active remote SDP while taking the local fingerprint from active local SDP. The rebuilt packed artifact then passed pairing, calculator RPC and subscribed event delivery in two Safari 27.0.1 tabs; the same artifact passed in two Chrome Canary `160.0.8189.0` tabs. Exact artifact digest and measured observations are recorded in [TASK-043](../done/TASK-043-diagnose-packed-safari-pairing-failure.md) and [the browser matrix](../../docs/BROWSER-MATRIX.md). This is bounded same-host local evidence, not a broad Safari support claim. No physical-device, cross-network, public deployment or publication evidence exists.

Updated [browser matrix](../../docs/BROWSER-MATRIX.md), [security review](../../docs/SECURITY-REVIEW.md), [compatibility](../../docs/COMPATIBILITY.md), [release checklist](../../docs/RELEASE-CHECKLIST.md) and `CHANGELOG.md`. Candidate scope is explicitly limited to the manual-signaling example. Toolchain/unit/type/build/package checks were previously recorded as passing on 2026-11-28; exact commands and counts are in `PROJECT.md` and the release checklist.

Blockers: independent security sign-off (TASK-053), physical cross-device/network and relay-fallback evidence (TASK-052), and final packed stable-browser and npm release assurance remain open. TASK-050 completed local lifecycle evidence in stable Chrome and Safari. TASK-054 records the approved package policy and declined preview. TASK-046 budgets are implemented with local validation, though workload tuning remains open. TASK-047 completed provider interfaces. TASK-048/049 deferred Trystero and PeerJS as transport adapters; TASK-062 supplies a locally tested separate PeerJS signaling candidate. TASK-051 completed sensitive-data safeguards. TASK-044 defines and tests RPC dispatch linearization and cooperative cancellation. TASK-043 resolved the reproduced Safari defect. No owner has accepted residual risks. M5 requires all applicable general-release evidence and formal owner approval.

On 2026-11-29 TASK-050 recorded the rebuilt Chrome Stable lifecycle pass and TASK-054 recorded the approved npm package policy and declined preview. The packed stable-browser matrix, physical network validation, independent review and npm release assurance remain open.

# Validation

The recorded local `mise exec -- pnpm check`, offline package/type/import checks and final-artifact browser flow passed. Exact candidate revision is an uncommitted working tree, so no commit SHA applies. Do not interpret these checks as independent review, cross-browser, cross-network, public deployment or release approval.
