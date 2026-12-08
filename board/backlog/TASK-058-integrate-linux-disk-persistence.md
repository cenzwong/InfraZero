---
id: TASK-058
title: Integrate opt-in Linux guest disk persistence
priority: medium
created: 2026-11-28
depends_on: [TASK-056]
labels: [P10, E10.1, runtime-linux]
---

# Goal

Preserve only the selected runtime disk across page reloads.

# Context

[Portable Linux specification](../../docs/specs/portable-linux-runtime.md) and [proposed ADR-014](../../docs/decisions/ADR-014-optional-portable-linux-runtime.md).

# Scope

- Use upstream IndexedDB disk support and application/runtime namespacing. Implement scoped explicit reset, quota diagnostics and flush before shutdown.
- Document same-origin limits, active-disk collision handling and browser-data clearing.

# Acceptance Criteria

- [ ] A real browser reload retains a guest file only when persistence is enabled. Reset removes the selected disk without touching a second namespace.
- [ ] Quota errors, concurrent access behavior and flush/cleanup are exercised.

# Implementation Notes

Pending.

# Validation

Use the mise-managed workspace for package commands. Record exact commands, pins, outcomes and browser evidence for the acceptance checks.
