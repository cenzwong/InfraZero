---
id: TASK-049
title: Evaluate PeerJS as an optional signaling adapter
priority: medium
created: 2026-11-28
depends_on: [TASK-004, TASK-010, TASK-047]
labels: [P4, E4.2, provider, peerjs, research]
---

# Goal

Make an evidence-backed go, defer or no-go decision for an optional PeerJS adapter without making PeerServer or public ICE services mandatory.

# Context

TASK-004 reviewed PeerJS 1.5.5 metadata and TASK-010 deferred implementation. SR-01 calls for evaluating PeerJS under a provider-agnostic boundary. Existing docs do not prove an InfraZero authenticated PeerJS path or a privacy/availability-acceptable signaling configuration.

Relevant finding: SR-01. Reference: TASK-004, TASK-010, TASK-047, [ADR-003](../../docs/decisions/ADR-003-provider-boundaries.md), and `docs/research/REFERENCES.md`.

# Scope

- Re-pin and inspect version, dependency tree, license, PeerServer deployment/defaults, ICE configuration, browser support metadata, connection lifecycle, metadata exposure, availability and failure behavior.
- Use the TASK-047 provider contract to evaluate isolated two-context connect, bounded data, live-channel identity binding, disconnect and reconnect.
- Record whether the usable configuration requires a public or self-hosted PeerServer, STUN or TURN; describe operational/privacy trade-offs without assuming a service is acceptable.
- Recommend go/defer/no-go. Implement only an optional adapter that passes provider contract, package and security evidence; a defer/no-go records reasons and reevaluation trigger.
- Update ADR-003, BROWSER-MATRIX.md and the security review with actual evidence and limitations.

## Non-goals

- No mandatory PeerJS or PeerServer dependency, default signaling vendor, broad support claim or package split.
- Peer IDs and connection metadata never substitute for InfraZero identity or authorization.

# Acceptance Criteria

- [x] Version, license, resolved dependency tree, PeerServer/ICE requirements, privacy and availability assumptions are recorded from source and the isolated install.
- [x] The two-tab experiment records connect, four-byte exchange, failed binding, disconnect and a fresh connection; larger bounds remain unverified.
- [x] Decision is defer; no unsupported adapter is shipped and no contract or security pass is claimed.
- [x] Signaling service dependencies and availability limits are explicit.
- [x] Research, ADR, matrix and security review records are updated.

# Implementation Notes

Keep PeerJS optional and outside the core package's required dependency graph. If implementing an adapter, record exact source, license, modifications and regression coverage.

# Validation

- Run required source and license review; include exact version/revision.
- If an adapter is implemented: `mise exec -- pnpm check`, shared provider contract suite, clean packed consumer, and separate-browser-context tests with exact environment and negative authorization cases.
- No preview/release or cross-network claim follows from this task alone.

## Investigation in progress

- On 2026-11-28 `mise exec -- pnpm view peerjs@1.5.5 version license dist.integrity dependencies --json` returned version `1.5.5`, MIT, integrity `sha512-viMUCPDL6CSfOu0ZqVcFqbWRXNHIbv2lPqNbrBIjbFYrflebOjItJ4hPfhjnuUCstqciHVu9vVJ7jFqqKi/EuQ==`, and dependencies `@msgpack/msgpack ^2.8.0`, `eventemitter3 ^4.0.7`, `peerjs-js-binarypack ^2.1.0`, and `webrtc-adapter ^9.0.0`. Exact resolved versions, transitive licenses, source revision and browser behavior remain to be determined.

## Decision and evidence

**Defer.** [The PeerJS 1.5.5 record](../../docs/research/PEERJS-155.md) documents exact package pins and licenses, public PeerServer/ICE defaults and privacy limits, a same-host two-tab byte exchange, added-channel ownership, initial pairing timeouts and subsequent fresh connection/disconnect. TASK-062 later identified serialized browser-control calls as the cause of the initial timeout; concurrent pairing and RPC succeeded, but PeerJS observed raw handshake frames on the shared channel. The shared transport and negative authentication suites were not run against a PeerJS adapter; no production adapter or dependency was added.

Board checks on 2026-11-28: 62 unique task IDs, all dependencies resolve and are acyclic, and ready dependencies are done; a local link scan checked 114 Markdown files with zero missing local links. `git diff --check` passed for tracked changes.
