---
id: TASK-035
title: Implement the foreground Node.js peer
priority: medium
created: 2026-11-27
depends_on: [TASK-026]
labels: [P6, E6.1, node, post-mvp]
---

# Goal

Run one named workload in a foreground Node.js process using the transport and support limits selected in TASK-026.

# Context

[Handoff section 26](../../handoff.md#26-implementation-roadmap) schedules headless support after browser release. Use the approved runtime and transport decision from TASK-026.

# Scope

- Wire only the approved Node.js transport, portable protocol and authenticated RPC to a foreground command.
- Add explicit configuration, scoped identity and workload-data storage, diagnostics and graceful shutdown. Keep Node-only imports behind the Node entry point.

# Acceptance Criteria

- [ ] The command starts and stops on the selected Node version, persists and reloads configured identity and workload data, and releases connection and storage resources on shutdown.
- [ ] Invalid configuration fails clearly and diagnostics omit secrets. The browser build and package dependency guard pass.

# Implementation Notes

Keep the foreground runtime tied to the selected workload and record supported configuration in its runbook.

# Validation

Run focused configuration, persistence and lifecycle checks, smoke the foreground command with the selected transport, and repeat the browser bundle guard from TASK-034.
