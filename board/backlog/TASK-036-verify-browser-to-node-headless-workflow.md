---
id: TASK-036
title: Verify the browser-to-Node headless workflow
priority: medium
created: 2026-11-27
depends_on: [TASK-035]
labels: [P6, E6.1, node, testing, post-mvp]
---

# Goal

Produce the M7 acceptance evidence for the supported browser and Node.js workload.

# Context

Use TASK-035’s foreground command and the support matrix from TASK-026. [Handoff section 37](../../handoff.md#37-programme-projects-epics-and-task-planning-contract) requires runtime proof.

# Scope

- Exercise authenticated RPC in both directions, reconnect, authorization failures, restart persistence, graceful shutdown and operation with no other browser peer online.
- Record exact supported browser, runtime, transport and signaling configurations, operational limits and test evidence.

# Acceptance Criteria

- [ ] The selected browser and Node peers pass both RPC directions, restart and reconnect checks, and negative authorization tests.
- [ ] The Node-hosted service remains available to a fresh browser client after the original browser closes. Browser regressions and dependency guard pass.
- [ ] A mandatory failure blocks M7 and is recorded with its reproduction and unblock condition.

# Implementation Notes

Scope availability claims to the explicitly hosted workload.

# Validation

Run the browser and foreground Node integration harness, restart from the same configured storage, close the original browser, connect a fresh one, and repeat the browser release regressions affected by the change.
