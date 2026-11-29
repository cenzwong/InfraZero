---
id: TASK-045
title: Design the runtime-local resource budget contract
priority: high
created: 2026-11-28
depends_on: [TASK-013, TASK-018, TASK-020]
labels: [P4, E4.2, security, resources, architecture]
---

# Goal

Specify a small, configurable resource-budget API that can enforce both per-identity and aggregate limits within one InfraZero runtime instance without a mandatory service or external dependency.

# Context

SR-04 found that the library bounds individual RPC peers and transfer peers but has no per-identity request rate or shared runtime-wide budget. Existing per-peer defaults and hard ceilings are in `src/rpc.ts` and `src/transfer.ts`. A caller currently assembles those peers directly; there is no runtime singleton to own process-wide state. User steering requires native bounded data structures, configurable budgets, and an explicit distinction from distributed/service-wide quotas.

Relevant findings: SR-04, SEC-06. Reference: [ADR-004](../../docs/decisions/ADR-004-protocol-and-security.md) and [the security contract](../../docs/SECURITY.md).

# Scope

- Inventory active connections, RPC active/pending calls, frame bytes, transfer bytes/concurrency, and request-rate enforcement and ownership in the current implementation.
- Specify a caller-created, optional budget/context object shared across connections; define how a transport connection is accounted before authentication and how its accounting is associated with a verified identity after pairing.
- Define finite defaults, configurable ceilings, cleanup on disconnect/close/abort, and behavior when the budget is exhausted. Use bounded in-memory maps/windows or token buckets with explicit cardinality limits; do not require Redis, a server, or a logging/metrics service.
- Preserve existing per-peer guards as defense in depth. Specify whether and how RPC, transfer, and provider connection establishment consume shared budget units.
- Record API shape, identity lifecycle, limits, trade-offs and validation plan in ADR-004 or a linked focused decision record. Do not create a package split.

## Non-goals

- Do not claim distributed quotas or coordinate separate tabs/devices/processes.
- Do not implement a mandatory network service, enterprise policy engine, or unbounded telemetry surface.
- Do not select application-specific workload budgets.

# Acceptance Criteria

- [x] Each user-required budget dimension maps to a concrete enforcement point or an explicit reason it is not enforceable inside the library.
- [x] API specifies finite defaults and hard ceilings, safe behavior when a caller omits the shared context, and bounded cleanup for identity/connection churn.
- [x] The contract cannot disable mandatory protocol, message-size, identity, or authorization invariants through configuration.
- [x] A test design covers per-identity and aggregate exhaustion, release after success/failure/abort/disconnect, and isolation between separate runtime contexts.
- [x] ADR/docs state that budgets are local to the supplied runtime context and do not promise service-wide rate limits.
- [x] Planning/documentation checks pass; no product test was required for this design-only ticket.

# Implementation Notes

The minimal reliable shape is a shared application-created context in the root library, not a global singleton. Keep APIs consistent with existing constructor options and avoid module-global identity maps. Record the proposed defaults as proposals until implementation and workload validation support them.

# Validation

- Check every current limit against source and tests; link source paths and defaults in the decision record.
- Run the documented board/dependency and local Markdown-link checks.
- Do not report resource enforcement as implemented until the follow-on implementation ticket passes its regressions.

## Design and evidence

- Added [RESOURCE-BUDGETS.md](../../docs/RESOURCE-BUDGETS.md) with a proposed caller-created `ResourceBudgetContext`, pre-auth aggregate accounting, verified-identity association after pairing, bounded identity cardinality, finite proposed defaults/hard ceilings, failure/cleanup rules, enforcement mapping and the follow-on regression matrix.
- Reviewed current source limits in `src/transport.ts`, `src/rpc.ts`, `src/transfer.ts` and `src/webrtc.ts`. Existing per-peer RPC/transfer/buffer/frame bounds remain defense in depth; request-rate and shared aggregate enforcement are not implemented.
- Updated [ADR-004](../../docs/decisions/ADR-004-protocol-and-security.md) and TASK-046 to link the proposed design. All values are explicitly proposals until TASK-046 tests and workload validation.
- Markdown relative-link validation passed; board frontmatter/dependency validation passed for 54 tasks; `git diff --check` passed. No product tests were run, as this is a design-only task.
