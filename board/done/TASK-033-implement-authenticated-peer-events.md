---
id: TASK-033
title: Implement best-effort peer messaging and subscriptions
priority: high
created: 2026-11-27
depends_on: [TASK-014]
labels: [P1, E1.3, messaging, browser]
---

# Goal

Let an authenticated peer send a direct application event or broadcast a topic event to eligible connected peers.

# Context

[Handoff section 14](../../handoff.md#14-messaging-and-events) requires best-effort peer messaging, broadcast and topic subscriptions. Reuse the generic event envelope and authenticated connection lifecycle.

# Scope

- Implement direct delivery, best-effort fan-out, topic subscription with unsubscribe, and deterministic cleanup on close.
- Enforce the connection’s event authorization and existing message bounds. Document recipient selection, unavailable peers and error semantics.

# Acceptance Criteria

- [x] An authenticated peer sends a direct event and broadcasts a topic event to subscribed eligible peers. Unsubscribed peers receive no handler call.
- [x] Unauthorized, malformed and oversized events reach no subscriber. Unsubscribe and close clean up listeners, and a closed recipient cannot stall fan-out.
- [x] The public API describes best-effort delivery and the absence of durable queues or replay.

# Implementation Notes

TASK-015 demonstrates the event API. Add event metadata only where required by the typed envelope or authorization.

# Validation

Run deterministic unit and in-process checks with a sender and multiple recipients. Cover direct delivery, fan-out, authorization, malformed input, unsubscribe and disconnect.

## Completion Notes

- Added `createPeerEventHub()` with direct recipient selection by authenticated identity fingerprint, best-effort broadcast results, local topic subscriptions, per-subscriber capability checks, bounded duplicate event IDs and deterministic listener cleanup.
- Added the internal core in `src/events-core.ts`; the public facade accepts only sessions issued by pairing and bound to the exact supplied transport. Applied the same exact-connection guard to `createRpcPeer()` after discovering that a valid session could otherwise be attached to a different transport.
- Receivers reject malformed/oversized envelopes before dispatch. A valid but unauthorized event produces a bounded error observation and no handler call. Unsubscribed topics do not invoke handlers. Disconnect resolves any outstanding fan-out wait without blocking other recipients.
- Added `docs/architecture/EVENTS.md` and linked the contract from the protocol, architecture index and package README. Events remain best-effort: transport acceptance is not remote handler execution, persistence or acknowledgement. No durable queue, replay, or retry is provided.
- No browser event integration harness was run. The authenticated Remote Calculator (TASK-015) remains the browser-level integration proof.

## Validation Evidence

- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm format` — passed.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` — passed: format check, lint, TypeScript typecheck, 10 test files / 80 tests, and TypeScript build.
- `tests/events.test.ts` covers public rejection of a structurally forged session, direct and broadcast event routing, unsubscribed-topic suppression, capability rejection before handler dispatch, malformed and oversized input, duplicate IDs, unsubscribe, stalled-recipient disconnect, unknown peers and unauthorized senders.
- mise emitted cache write warnings for an external Python plugin cache path; pinned Node/pnpm execution and all package checks completed successfully using the project mise config.
