---
id: TASK-007
title: Implement first-party browser WebRTC provider
priority: critical
created: 2026-11-27
depends_on: [TASK-006]
labels: [P1, E1.1, transport, browser]
---

# Goal

Provide an independently authored browser WebRTC data-channel adapter that conforms to InfraZero's generic transport contract.

# Context

Use the contract in `src/transport.ts`, the handoff transport rules in [section 10.1](../../handoff.md#101-transport-contracts), and the security boundary in [ADR-003](../../docs/decisions/ADR-003-provider-boundaries.md). `RTCPeerConnection`, discovery and signaling belong to the caller or a separate provider. PocketDB will refactor to consume InfraZero; its WIP implementation is not a prerequisite or source to adapt (ADR-006). The provider must not treat its `peerId` as authenticated identity.

# Scope

- Add a focused browser-only module under `src/` that wraps a caller-supplied `RTCDataChannel`; export only the factory and public option types needed by consumers.
- Define and document supported channel modes, initial and terminal state mapping, reliable ordered delivery assumptions, binary-only payload handling, negotiated/configured frame limits, bounded send buffering, failure reporting and listener teardown.
- Snapshot outgoing bytes before asynchronous backpressure waits. Deliver independent byte arrays to subscribers. Reject invalid state and oversize messages with stable `TransportError` codes.
- Do not create peer connections, select ICE servers, signal peers, authenticate the remote peer, add a discovery SDK, or import PocketDB, Node.js, Bare, Pear or Holepunch packages.
- Add deterministic unit coverage using a narrow fake `RTCDataChannel`, plus a browser-only harness that creates two real local `RTCPeerConnection` instances with no external signaling service.
- Record first-party provenance and browser-only evidence boundaries in transport documentation.

# Acceptance Criteria

- [x] The adapter implements `TransportConnection` and is exported from the public entry point.
- [x] Unit tests cover connecting/open/closed/error state mapping, bidirectional binary delivery, byte-limit boundaries, backpressure ordering, send failure, invalid text payload, idempotent disconnect and listener cleanup.
- [x] The browser harness proves two local real data channels exchange binary payloads in both directions and close; it does not claim public-network reachability or signaling support.
- [x] Browser production output contains no Node.js, PocketDB, Bare, Pear or Holepunch imports.
- [x] Documentation identifies this as first-party implementation, states adapter limits, and distinguishes unit checks from the real-browser local-peer result.

# Implementation Notes

Keep the factory narrow: an application or separately selected signaling module owns `RTCPeerConnection` creation and channel negotiation. Use explicit safe defaults where the browser's negotiated SCTP maximum cannot be observed from the supplied channel. Avoid mutation of unrelated channel state unless required for correct byte delivery; document any such mutation.

Implemented in `src/webrtc.ts` as an independently authored wrapper over a caller-negotiated reliable ordered `RTCDataChannel`. It rejects unordered/partially reliable channels, uses a 65,536-byte default frame cap, bounds buffered and outstanding bytes, serializes sends in invocation order, snapshots outgoing and received frames, and restores `binaryType` after terminal cleanup. It does not create peers or include discovery, signaling, authentication or PocketDB code.

# Validation

Validation performed with mise Node `26.13.1` and pnpm `12.23.0`:

- `mise exec -- pnpm exec vitest run tests/webrtc.test.ts` — PASS, 10 focused tests.
- `mise exec -- pnpm check` — PASS after removing the reported lint warning: formatting, lint, typecheck, 35 tests across 3 files, and TypeScript build.
- `mise exec -- pnpm build` — PASS; emits the public ESM adapter under `dist/`.
- `rg -n -i 'node:|@pocketdb/|pocketdb|bare|pear|holepunch' src dist` — no matches; browser library source and emitted modules contain no banned runtime imports/references.
- `python3 -m http.server 4173 --bind 127.0.0.1`; opened `http://127.0.0.1:4173/tests/browser/webrtc.html` in Chrome 156 — PASS. Two local peers with `iceServers: []` exchanged `[0, 1, 127, 255]` and `[9, 8, 7]`, then closed. SDP was exchanged locally in-page; this does not establish a signaling service, public-network or cross-network path.

The initial `pnpm check` emitted one Biome non-null assertion warning after its tests and typecheck passed; the test assertion was corrected and the final full check passed without warnings. mise emits an unrelated global pypi-plugin DNS warning in this sandbox; pinned Node/pnpm execution still succeeds. Hosted CI was not run.
