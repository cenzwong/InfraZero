---
id: TASK-048
title: Evaluate Trystero as an optional discovery and signaling adapter
priority: medium
created: 2026-11-28
depends_on: [TASK-004, TASK-009, TASK-047]
labels: [P4, E4.2, provider, trystero, research]
---

# Goal

Make an evidence-backed go, defer or no-go decision for an optional Trystero adapter without making Trystero or public relay infrastructure mandatory.

# Context

TASK-004 reviewed Trystero 0.27.0 documentation and TASK-009 deferred implementation before live InfraZero identity binding was proven. SR-01 now directs a provider-agnostic architecture and asks for Trystero as one optional adapter candidate. Existing source review is not runtime, privacy or availability evidence.

Relevant finding: SR-01. Reference: TASK-004, TASK-009, TASK-047, [ADR-003](../../docs/decisions/ADR-003-provider-boundaries.md), and `docs/research/REFERENCES.md`.

# Scope

- Re-pin and inspect the candidate version, transitive dependencies, licenses, browser APIs, signaling/relay topology, ICE defaults, peer lifecycle, privacy exposure, availability assumptions and failure behavior.
- Use the TASK-047 adapter contract to evaluate isolated two-context connect, bounded data, live-channel identity binding, disconnect and reconnect behavior.
- Record exact dependency tree, browser versions, signaling configuration, data paths and any public service dependency.
- Recommend go/defer/no-go. Implement an optional adapter only if all acceptance evidence can be produced without changing core identity, bypassing channel binding or adding a mandatory dependency. A defer/no-go must still document reasons and a bounded reevaluation trigger.
- Update ADR-003, BROWSER-MATRIX.md and the security review with actual evidence and limitations.

## Non-goals

- No mandatory Trystero dependency, hosted relay service, broad support claim or package split.
- No assumption that Trystero's own identity or encryption satisfies InfraZero authorization.

# Acceptance Criteria

- [x] Version, license, resolved dependency tree, signaling/relay and ICE/privacy/availability assumptions are recorded from primary source evidence.
- [x] An isolated two-context experiment records connect, small bytes, disconnect and reconnect; it records why live binding could not be tested.
- [x] Decision is defer; no unsupported adapter is shipped and no transport or channel-binding pass is claimed.
- [x] Public signaling dependencies and availability limits are explicit.
- [x] Research, ADR, matrix and security review records are updated.

# Implementation Notes

Keep Trystero optional and outside the core package's required dependency graph. If implementing an adapter, record exact extracted or wrapped source, license, modifications and regression coverage.

# Validation

- Run required source and license review; include exact version/revision.
- If an adapter is implemented: `mise exec -- pnpm check`, shared provider contract suite, clean packed consumer, and separate-browser-context tests with exact environment and negative authorization cases.
- No preview/release or cross-network claim follows from this task alone.

## Investigation in progress

- GitHub tag `0.27.0` resolves to commit `8d3f57ef42c3d622840eec479784c99deeeb2d05`. The tagged source manifests declare MIT for `trystero`, `@trystero-p2p/nostr`, and `@trystero-p2p/core`. The root package depends on Nostr, which depends on core and `@noble/secp256k1` `^3.2.0`; core's manifest declares no runtime dependencies. Exact published resolution, integrity and the Noble license still need verification; workspace specifiers are not a resolved consumer dependency tree.
- Tagged upstream peer source creates its own `RTCPeerConnection` and data channel; the 0.27.0 release says direct peers expose the peer connection through `room.getPeers()`. Whether a separate InfraZero-owned data channel can be negotiated and retain the required live binding without interfering with Trystero remains untested.
- A `mise exec -- pnpm view trystero@0.27.0 ...` registry lookup did not return before it was interrupted; no install or two-context provider experiment ran. Source files were inspected through the GitHub connector. This observation does not prove registry DNS failure or provider incompatibility.

## Decision and evidence

**Defer.** [The 0.27.0 research record](../../docs/research/TRYSTERO-027.md) pins the commit, isolated installed dependency tree and integrity, MIT declarations, exact same-host browser configuration, public signaling and ICE assumptions, positive byte exchange, the added-channel disconnect, subsequent rejoin, and the bounded condition for reevaluation. The transport and InfraZero channel-binding suites were not run against Trystero; it remains unsupported. No production adapter or dependency was added.

Board checks on 2026-11-28: 61 unique task IDs, all dependencies resolve and ready dependencies are done; a local link scan checked 112 Markdown files with zero missing local links. `git diff --check` passed for tracked changes.
