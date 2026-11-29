---
id: TASK-014
title: Define connection lifecycle and recovery behavior
priority: high
created: 2026-11-27
depends_on: [TASK-013]
labels: [P1, E1.3, lifecycle]
---

# Goal

Provide a documented client lifecycle for connecting, connected, closing, closed and failed states with bounded recovery behavior.

# Context

Browsers suspend tabs and interrupt connections; handoff section 10.7 prohibits assuming availability. PocketDB client code is a reference for timeout/retry cleanup.

# Scope

- Define connect deadline, retry policy, abort propagation, state events, close idempotence and late-connection cleanup.
- Do not retry application mutations automatically when outcome may be unknown.
- Add reconnect only for establishing transport/authentication; document state resynchronization ownership.

# Acceptance Criteria

- [x] State transitions are deterministic and observable.
- [x] Timeout/abort/close disposes late connections, listeners and timers.
- [x] Retry attempts are bounded and do not replay RPC mutations.
- [x] Documentation distinguishes reconnect from service continuity/failover.

# Implementation Notes

No availability or transparent failover promise is introduced.

`src/lifecycle.ts` adds `createConnectionLifecycle(establish, options)` as an internal root-library module, not a separate package. The caller's `establish` callback owns discovery/signaling and must return only a connected transport after any required authentication succeeds. Reconnect is an explicit retry of establishment; operation retry and state resynchronization remain application responsibilities. Defaults and hard ceilings are documented in [the transport architecture](../../docs/architecture/TRANSPORT.md).

# Validation

**Validation evidence (2026-11-28):** `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm format` and `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` passed. The full check ran Biome format/lint, TypeScript typecheck, 8 Vitest files / 64 tests, and the TypeScript package build. Lifecycle regressions in `tests/lifecycle.test.ts` use fake timers and the in-process transport to verify bounded retries, state events, active transport failure and explicit reconnect, attempt timeout, immediate abort propagation, close while establishing, late transport disposal, idempotent close, retry exhaustion and invalid hard-ceiling overrides. Timer assertions confirm successful and timed-out attempts leave no active timers; a close regression verifies the active transport listener is unsubscribed exactly once.
