---
id: TASK-061
title: Validate the static FastAPI and SQLite research workload
priority: medium
created: 2026-11-28
depends_on: [TASK-060]
labels: [P10, E10.1, runtime-linux, research]
---

# Goal

Evaluate whether a static project site can distribute a working local full-stack Linux application with durable data.

# Context

[IZ-HYP-001](../../docs/research/IZ-HYP-001-static-linux.md) builds on the [portable Linux MVP](../../docs/specs/portable-linux-runtime.md). This experiment follows MVP validation and does not gate ML or M5.

# Scope

- Prepare a pinned, reproducible guest image with Python, FastAPI and SQLite. Probe Node.js as a separate candidate workload. Document component provenance and redistribution obligations.
- Exercise successive JSON GET and POST requests from the frontend with guest networking disabled. Create, query and update SQLite data, prove retention through refresh and browser restart, and verify export and restore to a fresh guest disk.
- Record comparative workload performance and coverage against the hypothesis targets on desktop and mobile. Compare relevant JavaScript, Pyodide or native Linux baselines and isolated multicore where available.

# Acceptance Criteria

- [ ] Record the real-browser workload results and network trace, with success, failure or exact blockers for each hypothesis claim. Verify on standard GitHub Pages after deployment is authorised.
- [ ] Verify database restart persistence and export/restore with data checks. Record exact versions, cold/warm conditions, guest memory, browser responsiveness and workload timing, including coverage gaps.
- [ ] Update the research report with findings and any implications for ADR-014. Keep distributed execution outside this experiment.

# Implementation Notes

Pending.

# Validation

Use mise-managed package commands. Record reproducible guest image preparation, browser test commands, results, run environments and evidence for each claim.
