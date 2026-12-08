---
id: TASK-032
title: Prove Hello Peer over browser WebRTC
priority: high
created: 2026-11-27
depends_on: [TASK-008]
labels: [P1, E1.1, browser, example]
---

# Goal

Show that two independent browser contexts exchange bounded bytes through the direct WebRTC adapter at M1.

# Context

Use the transport contract and fixture from TASK-008. [Handoff section 37.3](../../handoff.md#373-milestones-and-exit-gates) puts Hello Peer before the secure SDK alpha.

# Scope

- Create a minimal static transport example with the explicit signaling setup documented by TASK-007.
- Exercise connection, exchange of text and binary data, and teardown using the direct WebRTC provider. Keep this example limited to non-sensitive sample data.

# Acceptance Criteria

- [x] Two independent browser contexts exchange the expected text and binary payloads in both directions and close cleanly.
- [x] The companion in-process check runs without external signaling. Document browser versions, signaling configuration, commands and the conditions under which the example runs.

# Implementation Notes

Added a static manual-signaling example in `examples/hello-peer/` that loads the built root library and wraps caller-created `RTCDataChannel` instances with the direct WebRTC transport. Offer and answer JSON are copied between two independent page contexts. The example sends the same sample text and byte sequence in both directions, and propagates remote close. It uses no authentication, provider package, STUN/TURN server, external signaling service, or PocketDB dependency; it is expressly limited to non-sensitive data.

## Validation Evidence

- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm format` — passed; formatted 29 files, no changes required.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` — passed: format check, lint, typecheck, 8 Vitest files / 64 tests, and TypeScript build.
- `python3 -m http.server 4173 --bind 127.0.0.1` — served the built root ESM entry and both example pages locally.
- Two independent pages in Google Chrome Canary 159.0.0.0, on one host with `iceServers: []`: manual SDP offer/answer exchange reached `connected`; each side received `Text: Hello from this browser` and `Binary: [0, 1, 127, 255]`; closing the offerer changed the answerer to `disconnected` and disabled its send controls.
- `tests/browser/webrtc.html` in the same Chrome Canary 159.0.0.0 session — displayed `result: PASS`, `iceServers: []`, and local in-page SDP signaling with no external service. The shared suite covers the bounded byte transport contract.

This evidence proves only the same-host local browser path in this Chrome Canary build. It does not establish public signaling, cross-network reachability, NAT traversal, supported-browser status, or authentication for the Hello Peer example. The mise resolver emitted cache-write warnings for a path outside the workspace; the configured Node.js and pnpm commands still completed successfully.

TASK-015 owns the authenticated consumer-facing example and secure SDK proof. This task verifies only the unauthenticated direct WebRTC transport example.
