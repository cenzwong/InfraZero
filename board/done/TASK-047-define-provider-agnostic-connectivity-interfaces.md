---
id: TASK-047
title: Define provider-agnostic discovery and connectivity interfaces
priority: high
created: 2026-11-28
depends_on: [TASK-006, TASK-007, TASK-008, TASK-020]
labels: [P4, E4.2, provider, signaling, architecture]
---

# Goal

Expose a small provider-agnostic contract for peer discovery, signaling, ICE configuration, connection establishment and provider lifecycle while keeping direct WebRTC usable without a central service.

# Context

The current `TransportConnection` contract separates byte transport and connection lifecycle, while direct WebRTC construction lives in `src/webrtc.ts`. Discovery/signaling and ICE policy are application-owned and manual SDP is currently the only packed reference flow. SR-01 requires standard interfaces, no mandatory centralized service, optional provider evaluation, and an application-usable validated configuration before general connectivity claims.

Relevant finding: SR-01. Reference: [ADR-003](../../docs/decisions/ADR-003-provider-boundaries.md), [ADR-002](../../docs/decisions/ADR-002-browser-first-runtime.md), and `docs/PROTOCOL.md`.

# Scope

- Inspect `src/transport.ts`, `src/webrtc.ts`, `src/lifecycle.ts`, `src/index.ts`, `examples/remote-calculator/`, and existing transport contract tests.
- Define interoperable interfaces for discovery, signaling exchange, ICE server policy, connection establishment and provider lifecycle/cleanup. Keep signaling untrusted and separate from identity and authorization.
- Preserve a zero-provider/manual-SDP reference path for local development and debugging. A caller may provide no signaling provider; the core must not select a mandatory service.
- Make providers optional adapters around the core contracts; do not add Trystero or PeerJS dependencies in this task.
- Implement the smallest root-library API surface justified by existing consumers. Reuse existing lifecycle and transport contracts; do not create a package split or an always-on service.
- Add type/contract tests and update ADR-003, SECURITY.md and BROWSER-MATRIX.md with the boundary and evidence state.

## Non-goals

- Do not choose a default hosted signaling, discovery or STUN/TURN vendor.
- Do not claim public connectivity, privacy, availability or cross-network support from interface tests.
- Do not add centralized infrastructure or make direct peer connections depend on a server.

# Acceptance Criteria

- [x] Discovery, signaling, ICE configuration, connection establishment and provider lifecycle have explicit typed contracts with clear ownership and cleanup.
- [x] Direct WebRTC and the manual SDP debugging flow still work without a discovery/signaling dependency.
- [x] Signaling metadata cannot grant identity, capability or authorization; secure operations still require the live connection-bound session.
- [x] Contract tests cover provider creation, success, failure, cancellation, disconnect and cleanup without a concrete external provider.
- [x] Public exports and docs accurately state optional provider semantics; no new runtime dependency is introduced.
- [x] `mise exec -- pnpm check` passes, and the direct WebRTC browser harness passes if public connection construction changed.

# Implementation Notes

Keep core interfaces minimal and provider-neutral. Record compatibility breaks, if any, before changing public types. The ADR remains proposed until provider-specific security and network evidence is independently reviewed.

# Validation

- `mise exec -- pnpm check` — required.
- Run transport/provider lifecycle contract tests.
- If direct browser connection behavior changes, rerun `tests/browser/webrtc.html` in available browsers and record exact environment; do not treat this as network reachability evidence.

## Implementation and evidence

- Added type-only root exports for optional discovery, signaling, application-selected ICE, outgoing/incoming connection establishment and provider creation/close. The generic connection type retains `BoundWebRTCConnection` for pairing. Delivered connections and subscriptions belong to the caller; closing a provider aborts pending work and releases provider resources. Provider labels are untrusted. No concrete provider or dependency was added, and existing direct WebRTC construction was not changed.
- `mise exec -- pnpm check` passed on 2026-11-28: format, lint, typecheck, TypeScript build and 18 Vitest files / 116 tests. `tests/connectivity.test.ts` exercises a deterministic in-process provider fixture including creation, discovery/signaling subscription, incoming and outgoing connections, failed/cancelled attempts, disconnect and cleanup; it verifies untrusted peer metadata cannot stand in for a bound RPC session. Existing shared transport and lifecycle tests also passed.
- No browser harness was rerun because direct browser connection construction did not change. The fixture does not prove actual provider interoperability, signaling security, cross-device reachability or relay behavior. Those remain TASK-048/049/052 and independent review gates.
- Board and documentation checks: all 61 task IDs are unique, all dependencies resolve, and ready-task dependencies are in `done/`; a local link scan checked 111 Markdown files with no missing local links. `git diff --check` passed for tracked changes.
