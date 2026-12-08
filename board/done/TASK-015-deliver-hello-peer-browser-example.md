---
id: TASK-015
title: Deliver the authenticated Remote Calculator example
priority: critical
created: 2026-11-27
depends_on: [TASK-009, TASK-010, TASK-032, TASK-033]
labels: [P1, E1.4, example, browser]
---

# Goal

Demonstrate the public browser API in a small static example that securely invokes one registered remote function.

# Context

Extend the transport proof from TASK-032 into the M2 public SDK example. Keep the calculator small and exercise messaging from TASK-033.

# Scope

- Build a static browser page with two independent peer roles, invitation/pairing, connection status, a remote calculator method and visible structured errors.
- Exercise direct WebRTC and all additional adapters approved for M2. Link the ADR rationale for each deferred adapter.
- Include a deterministic automated path using in-process transport and a browser path for supported network adapters.

# Acceptance Criteria

- [x] Two independent browser contexts pair via an invitation, invoke the explicitly registered calculator and display the result on the supported direct WebRTC path.
- [x] The example demonstrates a subscribed application event and records the supported setup conditions and measured time to first connection against the handoff’s 60-second target.
- [x] Unauthorized and malformed requests fail without executing the protected method.
- [x] Example code imports only documented public API and is deployable as static files.
- [x] Setup and limitations are documented; no Node daemon or user-managed backend is required.

# Implementation Notes

Do not add a large management console or optional service modules.

# Validation

Run example build, in-process integration tests, and independent-context browser tests. Record signaling setup, exact browsers and whether network paths were same-network or cross-network.

## Implementation Notes

- Added `examples/remote-calculator/` as an independently deployable static app. The owner generates an in-memory identity and scoped invitation, registers `calculator.add`, and emits `calculator.result`; the guest authenticates, calls RPC, and subscribes to the event. The app uses only the package root exports from `dist/index.js`.
- Added visible controls for a valid unauthorized method call and a malformed transport frame. The unauthorized call receives a structured `not-authorized` response; the owner's protected handler execution count stays zero. Malformed bytes close the connection and do not dispatch an RPC method.
- The first independent-context run found that the RPC facade closed a valid shared transport when it received an event envelope. Updated the RPC listener to ignore valid event/heartbeat envelopes owned by other facades on the same connection. The repeated browser run then showed both the RPC result and subscribed event while keeping the connection open.
- Trystero and PeerJS remain deferred by TASK-009/010. Direct WebRTC is the only adapter exercised. No signaling service or STUN/TURN servers are used; offer/answer SDP is copied manually. The test used two tabs on one host in Chrome Canary 159.0.0.0. Cross-network, Safari calculator, external signaling and public reachability were not tested.
- Browser-measured time from owner **Prepare offer** to first connected data channel: 4.13 seconds, within the handoff's 60-second target. This measurement includes local SDP handling and is specific to this run.

## Validation Evidence

- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm format` — passed.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` — passed: format check, lint, typecheck, 11 test files / 81 tests, TypeScript build.
- `tests/remote-calculator-integration.test.ts` — in-process owner/guest RPC and event test returns `20 + 22 = 42`, receives the subscribed result event, and rejects an unauthorized `calculator.admin` call before protected handler execution.
- Browser: two independent Chrome Canary 159.0.0.0 tabs at `127.0.0.1:4173`, same host, `iceServers: []`, manual local SDP, no external signaling. Both authenticated; guest saw RPC response and `calculator.result` event for `20 + 22 = 42`; owner showed one calculator execution and zero protected executions. Guest received remote `not-authorized` for `calculator.admin`; malformed bytes disconnected both sides. Time to first connection was 4.13 seconds. This is a local development check, not broader browser/network support evidence.
- mise printed warnings that its external Python plugin cache path was not writable; pinned Node/pnpm commands and all configured checks completed successfully.
