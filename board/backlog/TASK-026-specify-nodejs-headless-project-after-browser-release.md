---
id: TASK-026
title: Specify Node.js headless support after browser release
priority: medium
created: 2026-11-27
depends_on: [TASK-022]
labels: [P6, E6.1, node, post-mvp]
---

# Goal

Create a separately gated Node.js headless implementation plan only after browser MVP/release gates have passed.

# Context

Handoff section 26.8 places headless support after browser validation. PocketDB Node client is compatibility evidence, not proof that InfraZero has a native service runtime.

# Scope

- Select and document a pinned browser-compatible transport and signaling setup for one named workload. Use an isolated data-channel and authentication probe to evaluate the choice.
- Specify persistent identity and storage, lifecycle, foreground CLI, diagnostics and shutdown requirements.
- Specify browser-to-Node RPC in both directions, restart persistence, auth/resource invariants and no-browser-peer continuity test.
- Do not implement a daemon or add Node runtime imports to browser entry points.

# Acceptance Criteria

- [ ] Browser M5 gates are complete before this task starts.
- [ ] Runtime/transport matrix and exact support claims are evidence-backed.
- [ ] Node.js has an independent API/dependency boundary; service manager/daemon packaging is not presumed.
- [ ] The selected transport, workload and support limits are recorded in an ADR and the scope of TASK-035 and TASK-036 is confirmed.

# Implementation Notes

This task is explicitly post-browser and is not on the MVP critical path.

# Validation

Review browser release evidence and run the isolated compatibility probe with pinned Node and browser versions. Record commands and outcomes in the ADR. If the required transport or security probe fails, record the blocker and keep both delivery tasks ineligible. TASK-036 verifies the supported headless workflow.
