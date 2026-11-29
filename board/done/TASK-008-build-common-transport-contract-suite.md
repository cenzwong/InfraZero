---
id: TASK-008
title: Build a shared transport contract suite
priority: high
created: 2026-11-27
depends_on: [TASK-006, TASK-007]
labels: [P1, E1.1, testing]
---

# Goal

Make every supported transport adapter prove the same observable contract.

# Context

InfraZero needs adapter-independent regression coverage before provider proliferation. PocketDB's WIP contract suite is not a prerequisite or source to copy; this suite must exercise the accepted InfraZero API independently.

# Scope

- Add a provider-neutral contract runner under `tests/` that accepts an asynchronous pair factory and reports failures with provider and case names.
- Run the same contract cases against `createInProcessTransportPair` in Vitest and against two real local browser WebRTC channels in `tests/browser/webrtc.html`.
- Cover connected state, bidirectional ordered byte messages, exact message-size boundary and oversize rejection, per-subscriber byte ownership, disconnect propagation, terminal send errors, listener cleanup and idempotent teardown.
- Keep provider-specific discovery/auth tests outside the generic contract suite.

# Acceptance Criteria

- [x] The same provider-neutral contract runner executes against in-process and real browser WebRTC pairs.
- [x] Failures identify provider and contract case.
- [x] Test utilities use only InfraZero transport types and browser primitives; they have no application/database dependency or external signaling dependency.

# Implementation Notes

The browser pair is negotiated locally with ICE servers disabled; its SDP exchange is harness-only and does not establish Internet reachability or signaling support.

Implemented a dependency-free runner in `tests/transport-contract.js` with a TypeScript declaration for the transport pair factory. Vitest runs it against the 3-byte in-process pair; `tests/browser/webrtc.html` imports and runs the exact same runner against two real local WebRTC channels. Cases assert connected state/frame bound, bidirectional ordered bytes, subscriber copy isolation, exact maximum and oversize rejection, idempotent unsubscribe, disconnect propagation and terminal-send rejection. Failures include provider and case names.

# Validation

Validation performed with mise Node `26.13.1` and pnpm `12.23.0`:

- `mise exec -- pnpm exec vitest run tests/transport-contract.test.ts tests/webrtc.test.ts` — PASS, 11 tests (including the shared in-process contract and 10 adapter-specific cases).
- `mise exec -- pnpm typecheck` — PASS.
- `mise exec -- pnpm check` — PASS after final edits: format, lint, typecheck, complete Vitest suite and package build (36 tests total).
- Served the checkout with `python3 -m http.server 4173 --bind 127.0.0.1` and opened `http://127.0.0.1:4173/tests/browser/webrtc.html` in Chrome 156 — PASS. The page reports `result: PASS` after running the same nine contract cases against two peers configured with `iceServers: []`; SDP exchange is local to the page. No signaling service or cross-network path was tested.
- No PocketDB code or test file was copied or used as a runtime/test dependency. Hosted CI was not run; mise emitted an unrelated global pypi-plugin DNS warning while the pinned project tools executed successfully.
