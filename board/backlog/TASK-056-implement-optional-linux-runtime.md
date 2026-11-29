---
id: TASK-056
title: Implement the optional Linux runtime package
priority: medium
created: 2026-11-28
depends_on: [TASK-055]
labels: [P10, E10.1, runtime-linux]
---

# Goal

Provide the smallest usable Linux lifecycle and guest interface.

# Context

[Portable Linux specification](../../docs/specs/portable-linux-runtime.md) and [proposed ADR-014](../../docs/decisions/ADR-014-optional-portable-linux-runtime.md).

# Scope

- Require the TASK-055 proceed recommendation before promotion. Add an independently packaged, lazy-loaded wrapper with capability diagnostics, bounded configuration and structured errors.
- Implement progress, readiness, command arguments and streams, guest HTTP, bounded guest file exchange and idempotent flush/stop with forced fallback and failure cleanup. Map only supported upstream process semantics.
- Keep networking off by default. Any outbound option is explicit, with failure and trust behavior documented. Keep core dependency and exports independent.

# Acceptance Criteria

- [ ] Unit tests cover config, support detection, command argument fidelity, process exits versus runtime errors, transitions, failed start and cleanup.
- [ ] Real pinned base-system and Alpine smoke runs prove ARM64 commands and loopback HTTP; existing core package remains independent.

# Implementation Notes

Pending.

# Validation

Use the mise-managed workspace for package commands. Record exact commands, pins, outcomes and browser evidence for the acceptance checks.
