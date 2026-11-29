---
id: TASK-057
title: Prepare verifiable Linux runtime assets for static distribution
priority: medium
created: 2026-11-28
depends_on: [TASK-055]
labels: [P10, E10.1, runtime-linux]
---

# Goal

Produce reproducible, versioned assets and static deployment configuration.

# Context

[Portable Linux specification](../../docs/specs/portable-linux-runtime.md) and [proposed ADR-014](../../docs/decisions/ADR-014-optional-portable-linux-runtime.md).

# Scope

- Require a TASK-055 proceed recommendation. Prepare trusted, integrity-checked WASM, worker and Alpine artifacts, manifest and configurable project-subpath URL. Keep Debian conditional.
- Record byte sizes, MIME and Range behavior, upstream fallback trade-offs and supported deployment profiles. Prepare static-host configuration and component notices with licence texts and corresponding-source arrangements.

# Acceptance Criteria

- [ ] Preparation rejects mismatched integrity and reproduces pinned outputs.
- [ ] Standard Pages subpath asset loading and lazy transfer behavior are verified, including any documented fallback. Redistribution prerequisites are documented before deployment.

# Implementation Notes

Pending.

# Validation

Use the mise-managed workspace for package commands. Record exact commands, pins, outcomes and browser evidence for the acceptance checks.
