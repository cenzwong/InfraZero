---
id: TASK-020
title: Review abstractions across browser workloads
priority: high
created: 2026-11-27
depends_on: [TASK-019]
labels: [P3, E3.1, architecture, review]
---

# Goal

Use the authenticated Remote Calculator and independently authored photo-frame workload to decide which InfraZero contracts are shared and which belong in applications. PocketDB compatibility is a later downstream consumer proof (ADR-006).

# Context

The handoff requires application-driven design and warns against premature abstractions. The two browser workloads differ: registered calculator RPC/events versus photo-frame commands, playlist synchronization, and bounded binary assets. Neither workload justifies database engine or session policy in InfraZero.

# Scope

- Compare transport, identity, capability, RPC, lifecycle and transfer usage in the Remote Calculator and photo-frame consumer, linking to their implementation and regression tests.
- Record shared behavior, app-owned concerns, provider limitations and API friction.
- Propose only small contract changes tied to observed duplication or incompatibility; update ADRs and migration docs.

# Acceptance Criteria

- [x] Architecture review links each claim to both browser workloads' code and tests.
- [x] Shared contracts have evidence from both workloads; app-specific policies are explicitly excluded.
- [x] No public API change was needed; compatibility and regression planning are not triggered.
- [x] Unproven modules remain out of the core.

# Implementation Notes

This is a review gate, not permission for broad rewrite. The findings are recorded in [WORKLOAD-REVIEW.md](../../docs/architecture/WORKLOAD-REVIEW.md). Transport, identity/pairing, capability-checked RPC and close/lifecycle contracts are exercised by both browser consumers. Events remain calculator-only evidence; generic binary transfer remains photo-frame-only evidence. Keep both generic primitives, but do not claim two-consumer adoption for either.

No public API change or ADR update is recommended. Calculator and photo-frame payload schemas, playlist revisions, image policy, IndexedDB, event topics, timers, URL handling and reconnect decisions remain application-owned. The second consumer demonstrated no missing generic primitive that justifies expanding InfraZero.

# Validation

Reviewed both consumer implementations and regressions. The latest `mise exec -- pnpm check` passed formatting, lint, typecheck, build and 15 Vitest files / 97 tests. Local Markdown link validation passed for 82 files; board validation passed for 42 unique tasks, six-key frontmatter, existing dependencies and active-task dependency state; `git diff --check` passed. No API changed, so there are no additional affected API checks.
