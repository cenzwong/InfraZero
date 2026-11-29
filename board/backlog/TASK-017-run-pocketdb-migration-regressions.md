---
id: TASK-017
title: Verify PocketDB migration and security regressions
priority: low
created: 2026-11-27
depends_on: [TASK-016, TASK-030]
labels: [P2, E2.2, pocketdb, testing, security]
---

# Goal

Prove PocketDB’s selected browser transport path remains behaviorally and security compatible after adopting the InfraZero adapter.

# Context

PocketDB has transport, protocol, authentication, remote-access and browser integration suites. Their recorded status in task files is historical and must not replace a current run.

# Scope

- Map migrated behavior to the pinned transport, protocol, remote-access, browser and applicable existing PocketDB Node-client suites. Compare against TASK-030 and record any exclusions with rationale.
- Re-run the host-administration authentication browser harness referenced by PocketDB TASK-080. Compare its results with the baseline, record browser versions and whether the intermittent failure recurs, and keep unresolved mandatory authentication failures visible as a migration blocker.
- Exercise valid access, wrong peer/channel, expired/replayed/revoked capability, malformed/oversized messages, close/reconnect and request outcome behavior.
- Record cases not portable to InfraZero and keep them in PocketDB ownership.

# Acceptance Criteria

- [ ] Mandatory unit, browser, integration and applicable existing Node-client regressions pass on the migration revision. A failed or unverified mandatory check keeps this ticket blocked with evidence and a follow-up.
- [ ] Security invariants have negative tests proving handlers are not reached on invalid authentication.
- [ ] Compatibility matrix records test revision, environment and coverage gaps.
- [ ] No unverified historical PocketDB task evidence is represented as a current pass.

# Implementation Notes

This gate blocks PocketDB compatibility claims and downstream PocketDB-specific changes. It does not gate the InfraZero browser release candidate or core browser work (ADR-006). TASK-022 must be complete before TASK-016 starts.

# Validation

Use the test matrix and commands recorded in TASK-030, including `node apps/web/test/host-administration-browser.mjs` from the PocketDB snapshot. Run the affected InfraZero suites and record commands, outcomes, revisions and browser versions. Report local, physical-device and cross-network evidence separately.
