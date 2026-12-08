---
id: TASK-046
title: Implement runtime-local identity and aggregate resource budgets
priority: high
created: 2026-11-28
depends_on: [TASK-044, TASK-045]
labels: [P4, E4.2, security, resources, implementation]
---

# Goal

Enforce the reviewed runtime-local resource budget contract across provider connections, authenticated RPC and binary transfer while retaining existing per-peer hard bounds.

# Context

Implement only the API and default values specified and accepted by TASK-045. Current code provides per-peer bounds in `src/rpc.ts` and `src/transfer.ts`; this task adds an optional caller-shared context for aggregate and verified-identity coordination. The runtime must remain optional, lightweight and infrastructure-free.

Relevant findings: SR-04, SEC-06. References: TASK-045, [the proposed runtime-local budget design](../../docs/RESOURCE-BUDGETS.md), [ADR-004](../../docs/decisions/ADR-004-protocol-and-security.md), and [the security contract](../../docs/SECURITY.md).

# Scope

- Implement the shared in-memory budget context at the existing root-library boundary; no new package.
- Integrate the approved accounting points from TASK-045 for active connections, concurrent/pending RPC, bounded message sizes, transfer size/concurrency and per-identity request rate.
- Reserve and release capacity safely across successful completion, rejected requests, exceptions, caller cancellation, timeout, transport failure, peer close and identity/session revocation.
- Reassociate pre-authentication connection accounting with the authenticated identity without double charging or leaking reservations.
- Retain local per-peer ceilings. An omitted budget context must use finite safe defaults for each peer and must never bypass required identity/authentication checks.
- Document configuration, defaults, hard ceilings, exhaustion errors, ownership and local-only semantics.

## Non-goals

- No distributed/service-wide quotas, database coordination, Redis, peer relay service, enterprise policy engine or mandatory `InfraZeroRuntime` singleton.
- No automatic retry or mutation rollback after budget exhaustion or cancellation.

# Acceptance Criteria

- [x] All approved budget dimensions are enforced at the TASK-045 points with finite defaults and hard maximums; see RESOURCE-BUDGETS.md for exact limits and exclusions.
- [x] Tests cover identity rate and aggregate exhaustion, separate contexts and reservation release after success, rejection, exception, cancellation, disconnect and close. Transfer accounting tests use a stub pairing guard; the browser harness verifies real pairing separately.
- [x] Malformed or unauthorized requests do not dispatch application handlers; budget errors do not echo identity secrets or request payloads.
- [x] Resource accounting remains bounded in the 1,000-cycle in-process and 12-cycle authenticated browser tests; identity cardinality and idle eviction are covered separately.
- [x] Existing per-peer checks pass; the source/dist import scan finds no Node, Bare, Pear or Holepunch markers.
- [x] `mise exec -- pnpm check` passes; focused browser harnesses were rerun after connection and RPC changes.
- [x] SECURITY.md, PROTOCOL.md, ADR-004, SECURITY-REVIEW.md and RESOURCE-BUDGETS.md record the implementation and evidence limits.

# Implementation Notes

Record exact defaults, hard ceilings and reservation lifecycle in the task. Use bounded standard data structures; do not add external packages without a separate evidence-backed decision.

# Validation

- `mise exec -- pnpm check` — required.
- Run focused unit and integration cases for each reservation/release path; record counts and outcomes.
- If the provider facade changes, run its available browser harness and record exact browsers/configuration. This ticket alone does not prove cross-device or distributed quota behavior.


## Implementation and validation notes

- Added `createResourceBudgetContext` at the root library boundary. The context tracks finite aggregate/unauthenticated connections, verified-identity connection counts, RPC active/pending units and encoded request bytes, per-identity token buckets, transfers and directional transfer bytes. No singleton, timer, service, logger or new package is introduced.
- Integrated optional budget contexts into `createWebRTCPeer`, pairing, `createRpcPeer` and `createBinaryTransferPeer`. Pairing associates an existing connection lease only after mutual proof verifies the remote identity; transfer accounting requires the session bound to that exact transport.
- Defaults and ceilings are recorded in [RESOURCE-BUDGETS.md](../../docs/RESOURCE-BUDGETS.md). Connection reservation starts when the facade wraps the channel; caller-owned peer-connection creation, SDP and ICE work occur earlier and cannot be counted by this boundary.
- Regression coverage now includes unauthenticated/aggregate and per-identity connection limits, disconnect and context close, aggregate/per-identity RPC slots, pending requests and bytes, request-rate exhaustion, transfer byte/concurrency accounting, separate-context isolation, hard ceilings, idle identity eviction, and RPC lease release after success, handler failure and cooperative cancellation. Unauthorized RPC non-dispatch remains covered.
- `mise exec -- pnpm format && mise exec -- pnpm check` last passed 2026-11-28: format, lint, typecheck, TypeScript build and 17 Vitest files / 113 tests.
- Updated lifecycle harness passed in Safari 27.0.1 (UA `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0.1 Safari/605.1.15`) and Chrome Canary (UA `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/160.0.0.0 Safari/537.36`), local loopback `127.0.0.1:4183`, manual SDP, `iceServers: []`. It enabled budgets for wrapped connections, pairing and RPC. This is one-machine evidence; not Chrome Stable, public connectivity, or workload/resource-stress validation.
- A follow-up attempted an authenticated budgeted transfer round trip in the same browser harness. The sender's `send()` resolved, but the receiver's `onTransfer` callback did not arrive within 10 seconds and no receiver `onError` was observed. The assertion was removed from the committed harness pending diagnosis; no budgeted transfer browser success is claimed. Existing context-level transfer byte/concurrency accounting tests pass, but do not verify the transfer facade's full lifecycle.
- Follow-up 2026-11-28: added a dedicated WebRTC transfer connection, independently authenticated invitation/session, and runtime budgets at both endpoints to `tests/browser/pairing.html`. The harness passed twice in ego-browser Chrome `156.0.0.0` on macOS, local `127.0.0.1:4183`, local SDP, `iceServers: []`, including a five-byte integrity-checked transfer; the second result explicitly reported `dedicatedAuthenticatedBudgetedTransfer: true`. The previous removed assertion cannot be inspected, so the earlier timeout's root cause remains unproven. Transfer frames must use a dedicated connection; the RPC receiver closes a connection on malformed RPC frames. This is local same-host evidence, not stress, stable-channel or cross-network evidence.
- Added transfer-facade accounting tests for success, pre-abort, active cancellation, transport rejection, receive timeout, and sender/receiver close. These isolate accounting by stubbing the pairing guard; the browser harness provides real pairing evidence. Added WebRTC budget exhaustion/failure/close coverage and 1,000 in-process identity-associated connect/disconnect cycles. A failed WebRTC send previously released the lease while leaving its data channel open; the transport now closes the channel on failure.
- `mise exec -- pnpm check` passed 2026-11-28 after these changes: formatting, lint, typecheck, build, 19 Vitest files / 122 tests. Both `tests/browser/webrtc.html` and `tests/browser/pairing.html` passed in ego-browser Chrome `156.0.0.0` on macOS, `127.0.0.1:4183`, local SDP, `iceServers: []`; the latter included the dedicated budgeted transfer. No stable-channel range, physical-device, cross-network, or browser stress claim follows.
- Fixed an additional send-budget leak when secure transfer ID generation throws after reservation. A synthetic random-source failure regression proves the slot is reusable. The subsequent `mise exec -- pnpm check` passed 19 files / 123 tests, and the budgeted pairing/transfer browser harness passed again in Chrome `156.0.0.0` under the same local conditions.
- Added `tests/browser/budget-stress.html`: 12 sequential real authenticated connections, three guest identities, two contexts capped at one connection, and a fresh connection reservation after each disconnect. It passed on 2026-11-28 in ego-browser Chrome `156.0.0.0` on macOS, loopback, local SDP and no ICE servers. This is bounded same-host evidence, not a workload benchmark or cross-network proof.
- Fixed a provisional connection lease leak when a provider throws while registering its state listener; an isolated regression verifies capacity is immediately reusable. Added transfer receive-disconnect cleanup coverage. The latest `mise exec -- pnpm check` passed format, lint, typecheck, build, 19 files / 125 tests; direct source/dist import scan found no Node, Bare, Pear or Holepunch import markers. The pairing and stress browser harnesses passed after the listener cleanup change.
- Recovered the original removed browser assertion from the prior session record: it attached transfer peers to the same connections already used by RPC. A local Chrome 156 regression reproduces that mixed-protocol connection closing when RPC rejects the transfer frame; a dedicated separately paired connection successfully transferred and checked 262,181 bytes. This explains the earlier timeout and preserves the documented dedicated-connection contract.
- The latest `mise exec -- pnpm check` passed 19 files / 126 tests, including budget error identity sanitization. Remaining completion work: reconcile documentation and determine the scope of workload validation; broad workload tuning and independent release review remain M5 gates.

- Final audit: `mise exec -- pnpm check` passed 19 files / 127 tests on 2026-11-28. The RPC dispatcher now rechecks the authenticated session after caller-supplied budget accounting and immediately before dispatch; the regression proves a revocation during accounting prevents dispatch and releases its reservation. The local Chrome 156 pairing harness passed after this change. The 12-cycle browser stress and 262,181-byte transfer are bounded local checks, not workload tuning, supported-version claims, cross-network evidence or independent security review. Those remain release gates.
