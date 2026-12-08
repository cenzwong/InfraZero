---
id: TASK-060
title: Validate and document the portable Linux MVP
priority: medium
created: 2026-11-28
depends_on: [TASK-059]
labels: [P10, E10.1, runtime-linux]
---

# Goal

Produce a reviewable ML acceptance report and usage guide.

# Context

[Portable Linux specification](../../docs/specs/portable-linux-runtime.md) and [proposed ADR-014](../../docs/decisions/ADR-014-optional-portable-linux-runtime.md).

# Scope

- Run real-kernel integration tests and existing core checks using mise. Prove core-only packed consumers neither bundle nor download Linux assets.
- Cover unsupported browsers, commands and invalid command exits, missing image, guest internet disabled, HTTP, disk reload/reset and repeated start/stop. Record standard Pages and optional isolated results separately.
- Measure cold/warm startup, bytes, guest and observable host memory, command and HTTP latency and disk growth with exact environment and pins. Document install/use, asset prep, browser compatibility, limits and redistribution.

# Acceptance Criteria

- [ ] Every mandatory specification requirement has recorded evidence or an explicit blocker.
- [ ] Real integration and core checks pass; findings and usage docs are present. Adopt ADR-014 only after the required evidence and maintainer decision.

# Implementation Notes

Pending.

# Validation

Use the mise-managed workspace for package commands. Record exact commands, pins, outcomes and browser evidence for the acceptance checks.
