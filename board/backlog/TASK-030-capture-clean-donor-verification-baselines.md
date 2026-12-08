---
id: TASK-030
title: Capture clean PocketDB verification baseline
priority: low
created: 2026-11-27
depends_on: [TASK-003]
labels: [P2, E2.2, baseline, testing]
---

# Goal

Record a clean PocketDB verification baseline only when a downstream refactor to consume InfraZero is scheduled.

# Context

The reference report records a targeted 8-file / 78-test PocketDB run from a temporary checkout at the pinned commit, using dependencies from the existing checkout. This is limited historical evidence, not a reproducible clean-install or full-workspace baseline. PocketDB is WIP and will refactor to consume InfraZero. Do not spend effort completing this baseline while InfraZero is being finished; when the downstream migration is scheduled, select its actual revision and capture a fresh baseline for that change. This task is not a prerequisite for InfraZero transport design or browser-MVP completion. TASK-002 separately records w3dding-frame's declared lint/build baselines and missing test script.

# Scope

- Prepare clean, isolated source snapshots at the revisions in `docs/research/REFERENCES.md`.
- Run the documented PocketDB root checks and relevant transport, protocol, authentication, remote-access, browser and applicable existing Node-client checks. Record the matrix and commands for TASK-017.
- Inspect PocketDB TASK-080 and run its `node apps/web/test/host-administration-browser.mjs` harness from the pinned snapshot. Record historical CI evidence separately from observed runs, including browser versions and recurrence.
- Diagnose neither unrelated failures nor upstream defects in this task; create follow-up tasks with evidence where needed.
- Do not modify or push donor repositories.

# Acceptance Criteria

- [ ] Baseline report records PocketDB SHA, clean worktree state, tool versions, install commands, verification commands and actual outcomes.
- [ ] Test coverage is distinguished from lint, typecheck, build, browser and live-network evidence.
- [ ] Missing suites and environment blockers are explicit. The TASK-080 baseline documents reproducibility limits and cases that TASK-017 must recheck.
- [ ] Donor source checkouts remain unchanged.

# Implementation Notes

- Created `/private/tmp/infrazero-pocketdb-clean-baseline` as a detached clean snapshot at `393349a8301f32fecdd14b63b7896cfb24b59d57`; confirmed the live donor checkout stayed at the same SHA and its before/after `git status --short` output was byte-identical.
- Recorded the existing 8-file / 78-test subset separately from the clean baseline attempt in `docs/research/REFERENCES.md`.
- The exact pinned package manager could not be provisioned in this environment. The mise shim was denied user-level writes; npm's attempt to obtain pnpm 11.25.0 logged `ENOTFOUND registry.npmjs.org`. The installed pnpm 12.23.0 offline attempt lacked required metadata and reported Node `99999.0.0`, so it is not valid baseline evidence.
- The TASK-080 browser harness was attempted from the clean snapshot and stopped before launching a browser because Vite was not installed. No browser version or recurrence observation was produced.

# Validation

Exact source revision, clean snapshot and donor immutability were verified. Environment and command outcomes are recorded in `docs/research/REFERENCES.md`. The pinned clean install, root checks, node-client suites, and browser matrix were not run because the exact pnpm 11.25.0 and dependency installation were unavailable. The TASK-080 command failed at module resolution before browser launch. Historical TASK-080 outcomes are kept distinct from this observed attempt.

# Historical environment note

The earlier clean-install attempt could not provision this WIP revision's pinned pnpm 11.25.0: the environment denied mise's user-level tool-install/cache writes, the npm registry lookup returned `ENOTFOUND`, and the isolated pnpm 12 offline fallback lacked package metadata. This does not block InfraZero. If a downstream migration is scheduled, re-evaluate the environment and capture a fresh baseline for the actual PocketDB migration revision.
