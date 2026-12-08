---
id: TASK-044
title: Verify RPC authorization linearization and cooperative cancellation
priority: critical
created: 2026-11-28
depends_on: [TASK-013]
labels: [P4, E4.2, security, rpc, cancellation]
---

# Goal

Make the RPC dispatch authorization point and cooperative cancellation outcome explicit, implemented and regression-tested without promising rollback of application side effects.

# Context

Security steering defines successful authorization immediately before handler dispatch as the authorization linearization point. The existing RPC API passes an `AbortSignal` in `RpcHandlerContext`; the implementation also sends remote cancellation when a caller aborts or times out and aborts active handlers when the connection closes. `src/rpc.ts` currently checks session capability before dispatch. Existing deterministic consumer coverage is in `tests/remote-calculator-integration.test.ts`; browser negative cases are in `tests/browser/pairing.html`.

Relevant findings: SR-03, SEC-04, SEC-07. Reference: [ADR-004](../../docs/decisions/ADR-004-protocol-and-security.md) and [the security contract](../../docs/SECURITY.md).

# Scope

- Inspect `src/rpc.ts`, `src/pairing.ts`, `src/protocol.ts`, `tests/remote-calculator-integration.test.ts`, `tests/browser/pairing.html`, and `docs/PROTOCOL.md`.
- Preserve the capability/session check immediately before handler invocation as the dispatch linearization point. There is no request queue today; reject at capacity rather than adding a queue.
- Verify and fix only the missing lifecycle behavior: an RPC handler receives cooperative cancellation on caller cancel, timeout, transport close, or facade close; a request arriving after its session loses authorization is rejected before handler dispatch.
- Add deterministic asynchronous-handler regressions for revocation/disconnect during execution and for an authorization state change before a subsequent dispatch. Assert that an already-dispatched handler may have irreversible effects, the library does not roll them back or retry, and an unknown caller outcome remains explicit.
- Document that applications must inspect/observe `AbortSignal`, own transactions/idempotency, and perform their own rollback or compensation.

## Non-goals

- Do not add automatic rollback, exactly-once semantics, a job queue, cancellation framework, logging framework, or business authorization.
- Do not mark the finding independently reviewed or close M5.

# Acceptance Criteria

- [x] The authorization linearization point is the last successful capability/session check immediately before handler invocation; unauthorized and later requests do not dispatch.
- [x] Deterministic tests prove caller cancellation reaches an async handler, and the existing public browser harness covers timeout, disconnect, handler cancellation and facade close. The new regression proves a side effect performed before cancellation remains and is not represented as rolled back or safely retryable.
- [x] A deterministic test proves an authorization change before a later request prevents dispatch; already-dispatched work follows the documented execution contract.
- [x] Error outcomes distinguish `not-started`, `completed`, and `unknown` consistently, with no automatic retry.
- [x] Public API and protocol/security docs state the contract without duplicating application transaction or authorization responsibilities.
- [x] `mise exec -- pnpm check` passes, including the focused tests. Public-facade runtime behavior did not change, so no browser rerun was required for this slice.

# Implementation Notes

Use native `AbortController`/`AbortSignal` and existing request lifecycle ownership. The implementation already checked session authorization immediately before dispatch and propagated cancellation; this slice added explicit API comments, deterministic race/cancellation regressions and the protocol/security contract rather than adding a cancellation framework. Independent review remains a separate external task.

# Validation

- `mise exec -- pnpm format` — PASS; formatted 53 files, one changed.
- `mise exec -- pnpm check` — PASS: Biome format/lint, TypeScript typecheck/build, 16 test files / 101 tests.
- If `tests/browser/pairing.html` or public facade behavior changes: `mise exec -- pnpm build`, then serve the harness in the available Chrome and Safari environments; record exact browser versions and do not generalize beyond the runs performed.
- Record that no physical-device/cross-network evidence is produced by deterministic unit tests.
