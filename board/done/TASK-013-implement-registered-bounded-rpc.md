---
id: TASK-013
title: Implement registered bounded RPC
priority: critical
created: 2026-11-27
depends_on: [TASK-008, TASK-011, TASK-012]
labels: [P1, E1.3, rpc, security]
---

# Goal

Allow an authenticated peer to invoke only explicitly registered functions through correlated, bounded RPC requests.

# Context

Handoff sections 13 and 28 require request/response, structured errors, timeouts, bounded handling and authorization. Implement inside the existing root library using `TransportConnection`, `ProtocolEnvelope` and the session returned by TASK-012. PocketDB remote-access host is a reference for limits, not a generic contract or a prerequisite.

# Scope

- Implement registration/unregistration, invoke, correlation IDs, timeout/abort, structured remote errors and bounded active/completed request bookkeeping.
- Authorize connection-bound capability immediately before dispatch.
- Reject unknown methods, malformed arguments, duplicate IDs, oversized payloads and resource exhaustion without invoking handlers.
- Document mutation outcome semantics on timeout/disconnect.
- Add `src/rpc.ts` and export its public API from `src/index.ts`; keep method names, payload schemas, application behavior and capability mapping application-defined.
- Use one `RpcPeer` per authenticated `TransportConnection`/`AuthenticatedPeerSession`. Provide `registerMethod(name, requiredCapability, handler)` and `call(method, payload, options)` with per-call timeout and `AbortSignal`. Do not add service schemas or string-to-code dispatch.
- Correlate each request by its unique envelope `id`; send `response` or structured `error` with that same ID. Reject malformed/unknown frame shapes and duplicate active or recently completed IDs before handler invocation.
- Enforce configurable maxima for active inbound requests, pending outbound calls, completed-ID retention, per-call timeout, request bytes and response bytes. Defaults must be finite and no greater than the codec/transport's 64 KiB message bound. Validate caller overrides against documented hard ceilings.
- Bind each registered method to one required capability. Call `session.assertAuthorized(requiredCapability)` immediately before dispatch, and reject if the session is expired, revoked or disconnected. Do not accept a caller-supplied capability as authorization proof.
- On timeout or abort, send a `cancel` frame when the connection is usable, abort the handler's signal, clear timers/listeners/maps and reject locally with a typed error and explicit `OperationOutcome`. Never automatically retry a request. A mutation whose handler may have started reports `unknown`; one rejected before dispatch reports `not-started`; a received result/error reports `completed`.
- On handler failure, return a bounded generic remote error. Do not serialize stack traces, local exception messages, request payloads, capability tokens or key material. Preserve documented stable codes and retryability/outcome fields.
- Add unit tests for limits, correlation, registration, authorization, timeout/abort and cleanup, plus public-facade browser integration proving successful authenticated calls and zero handler invocations for rejected sessions/requests.

# Acceptance Criteria

- [x] An authorized registered call returns a correlated result in both directions, preserves `null`, binary and structured payload values, and dispatches exactly once.
- [x] Unknown/unregistered method, duplicate active/completed request ID, invalid envelope, malformed payload, oversized request/result, expired/revoked/disconnected session and missing capability all reject without invoking the rejected request's handler.
- [x] Active inbound/outbound counts, completed-ID retention, frame bytes and timeout duration have finite configurable defaults and documented hard ceilings.
- [x] Caller abort, remote cancel, timeout, handler rejection, disconnect and close clear pending entries, active entries, timers and subscriptions; late/duplicate responses do not settle another call.
- [x] Error envelopes use the existing bounded `ProtocolError` shape and preserve `not-started`, `unknown` and `completed` mutation outcomes without leaking local errors or secrets.
- [x] Authorization is rechecked immediately before dispatch, and the API cannot be constructed with a forged structural session object.
- [x] No arbitrary string-to-code evaluation or unrestricted remote code execution exists.

# Implementation Notes

Keep method schemas application-defined; do not introduce broad service contracts in this ticket. Add an unforgeable runtime brand/check for sessions issued by TASK-012 if required by the RPC constructor. Generic transports alone remain unauthenticated; do not add a bypass for tests or in-process connections.

Implementation is in the existing root library (`src/rpc.ts`) and is exported from `src/index.ts`; no package boundary was added. `RpcError.remoteCode` preserves the receiver's stable error code alongside retryability and operation outcome. Count and timeout defaults/hard ceilings are documented in `docs/PROTOCOL.md`. Security limits intentionally do not include application-level rate limiting, method schemas, replay-resistant mutation keys or idempotent retry policy.

# Validation


**Validation evidence (2026-11-28):** `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm format` and `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` passed. Check ran Biome format/lint, TypeScript typecheck, 7 Vitest files / 57 tests, and the TypeScript package build. The 10 RPC unit tests reject forged sessions, verify typed local/remote error fields and exercise defaults, transport clamping and invalid hard-limit overrides.

The public `tests/browser/pairing.html` harness passed in Google Chrome Canary `159.0.0.0` on 2026-11-28. It uses two independent `RTCPeerConnection`s, local SDP exchange and `iceServers: []`. The run covered authorized correlated RPC with `null`, binary and structured values; unknown method and missing capability rejection; malformed payload/frame and oversized request/result rejection; expired, revoked and disconnected session rejection; invalid limit overrides; inbound/outbound capacity; completed and active duplicate IDs; generic handler-error sanitization; abort, timeout, transport disconnect and facade close cleanup; and zero rejected-request dispatches. At the time of this original evidence, the final packed Safari 27.0.1 attempt had failed during pairing before RPC checks and its root cause was unresolved. TASK-043 later diagnosed and fixed that failure; the updated packed consumer passed authenticated Safari pairing, RPC and event delivery, as recorded in [TASK-043](TASK-043-diagnose-packed-safari-pairing-failure.md). TASK-012's earlier Safari pairing-only matrix remains separate evidence. These checks do not establish public signaling, NAT traversal, advertised-browser breadth or release acceptance.

TASK-043 later resolved the packed Safari pairing failure with active-SDP/live-certificate binding. Its rebuilt artifact passed the local calculator RPC and subscribed-event flow in Safari 27.0.1 and Chrome Canary 160.0.8189.0; see [TASK-043](TASK-043-diagnose-packed-safari-pairing-failure.md) and the [browser matrix](../../docs/BROWSER-MATRIX.md). This later smoke does not replace the broader security and browser gates.
