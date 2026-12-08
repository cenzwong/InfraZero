---
id: TASK-037
title: Deliver an approved Bare runtime peer
priority: low
created: 2026-11-27
depends_on: [TASK-027, TASK-036]
labels: [P7, E7.1, bare, conditional]
---

# Goal

Deliver M8 for one approved Bare target and workload after the Bare go decision and M7.

# Context

Use the [Bare decision protocol](../../handoff.md#38-bare-runtime-evaluation-protocol-decision-gate). TASK-027 may conclude go, defer or no-go. Promote this ticket only after go for a named target and workload. If the selection uses a Holepunch provider, add the relevant TASK-028 prerequisite before promotion.

# Scope

- Implement only the runtime services and provider needed by the approved workload. Keep the runtime outside browser entry points.
- Package a runnable artifact and verify the named workload, security, lifecycle and portable protocol on the selected target.

# Acceptance Criteria

- [ ] The approved workload passes end-to-end authentication, resource limits, shutdown and restart checks on the supported target.
- [ ] A clean native package consumer runs the workload and browser packaging remains independent. Any claimed runtime pair has its own passing integration result.

# Implementation Notes

Keep this ticket in backlog while the selection is pending. If the decision is defer or no-go, leave M8 inactive and link the decision from this ticket.

# Validation

Run the supported-target workload, security and lifecycle tests, a native pack/install smoke, and the browser packaging guard. Record exact commands and runtime support limits.
