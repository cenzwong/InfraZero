---
id: TASK-059
title: Deliver Linux Terminal and Portable HTTP Service examples
priority: medium
created: 2026-11-28
depends_on: [TASK-057, TASK-058]
labels: [P10, E10.1, runtime-linux]
---

# Goal

Prove local command and service workloads through static examples.

# Context

[Portable Linux specification](../../docs/specs/portable-linux-runtime.md) and [proposed ADR-014](../../docs/decisions/ADR-014-optional-portable-linux-runtime.md).

# Scope

- Use the existing example stack. Terminal exposes support diagnostics, progress, streams, stop, persistence and reset.
- Use bundled Linux HTTP tooling or a reproducible CPython image and render a guest response through the runtime. Exercise both examples with required assets available and guest internet disabled.

# Acceptance Criteria

- [ ] Both examples work at a repository subpath with no backend or proxy and release runtime resources on stop.
- [ ] Record an authorised Pages exercise or the exact blocker, including offline guest commands and actual guest-service output.

# Implementation Notes

Pending.

# Validation

Use the mise-managed workspace for package commands. Record exact commands, pins, outcomes and browser evidence for the acceptance checks.
