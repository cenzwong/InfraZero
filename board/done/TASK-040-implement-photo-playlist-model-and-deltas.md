---
id: TASK-040
title: Implement photo playlist revisions and deltas
priority: high
created: 2026-11-28
depends_on: [TASK-039]
labels: [P3, E3.1, consumer, state]
---

# Goal

Implement the photo-frame consumer's bounded, revisioned playlist model and deterministic incremental synchronization contract.

# Context

Use [the workload contract](../../docs/specs/photo-frame-workload.md), especially synchronization, roles and initial limits. Keep playlist policy inside `examples/remote-frame/`.

# Scope

- Add stable item IDs, monotonically increasing revisions, validated full snapshots and add/remove/reorder deltas against an acknowledged base revision.
- Enforce 128 items and 4 KiB URL references before mutating state. Reject missing-base, duplicate, stale, malformed and unsupported updates without changing the last valid revision.
- Add application-owned unit tests for initial sync, delta convergence, idempotency, ordering, validation and configured limits.
- Keep file bytes, IndexedDB persistence and reconnect transport orchestration out of this task.

# Acceptance Criteria

- [x] Independent admin/frame model instances converge after snapshot and successive add/remove/reorder deltas.
- [x] Duplicate operations are idempotent; missing-base/stale/oversized inputs are rejected without replacing the committed revision.
- [x] Limits and validation have deterministic consumer-owned tests.
- [x] No domain-specific playlist API is added to InfraZero.

# Implementation Notes

Use named consumer limits matching `docs/specs/photo-frame-workload.md`. Define the acknowledged-revision boundary explicitly.

# Validation

Run mise-managed consumer and repository checks. Record exact model test commands and failure-preservation assertions.

## Implementation Notes

- Added the consumer-owned `examples/remote-frame/playlist.js` contract and `playlist.d.ts` declarations. It supports stable URL/asset item IDs, immutable state, snapshots, monotonic add/remove/reorder deltas, exact base checks, and a bounded recent operation-ID window with conflict detection.
- Limits are 128 items, 4 KiB UTF-8 HTTPS URL references and 256 retained operation IDs. URL entries reject non-HTTPS schemes, credentials and fragments. Domain-specific playlist rules remain out of InfraZero.
- Delta/snapshot operations are pure: validation completes before a new immutable state is returned. A rejected operation leaves the previously committed state untouched. Equal snapshots and duplicate identical operations are idempotent; conflicting reuse of a revision or operation ID is rejected.
- `tests/remote-playlist.test.ts` covers two independently replayed states, snapshot/add/reorder/remove convergence, duplicate operation idempotency and conflict, stale/missing bases, malformed reorder, exact item/URL bounds, oversize rejection, duplicate IDs and invalid asset references.

## Validation Evidence

- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm format` — passed.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm vitest run tests/remote-playlist.test.ts` — passed: 6 tests.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` — passed: format check, lint, typecheck, 13 test files / 88 tests, and TypeScript build.
- mise printed warnings that its external Python plugin cache path was not writable; pinned Node/pnpm commands and all package checks completed successfully.
