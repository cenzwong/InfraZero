---
id: TASK-054
title: Decide package identity, license and release distribution policy
priority: high
created: 2026-11-28
depends_on: [TASK-021]
labels: [P4, E4.2, release, owner-decision, external-dependency]
---

# Goal

Record release-owner decisions for the package namespace, license, distribution target and whether to prepare a restricted experimental developer preview, separately from general browser release approval.

# Context

The package remains private and `UNLICENSED`; ADR-008 is proposed. User steering permits a restricted preview to be considered for controlled use but explicitly prohibits using it to bypass M5 general-release gates. No publication or deployment is authorized by this task.

References: TASK-022, ADR-008, `docs/RELEASE-CHECKLIST.md`, `docs/planning/RELEASE-SCOPE.md` and `docs/planning/MILESTONES.md`.

# Scope

- Present the existing package name/version, license state, distribution options, rollback implications and preview/general-release gate separation to the release owner.
- Record the owner's explicit namespace, license, distribution, versioning/changelog and preview/no-preview decisions in ADR-008 and release documentation.
- If a preview is selected, define who may access it, approved environments/use cases, explicit incomplete-review/connectivity disclosures, expiration/revocation/rollback and the fact that it is not production-ready, independently audited or generally supported.
- Keep M5 general-release requirements intact; a preview does not mark TASK-022 complete or change mandatory security invariants.

## Non-goals

- Do not publish, deploy, register a namespace, choose a license on the owner's behalf, or expose a public package.
- Do not claim an experimental preview has been approved before the release owner decides.

# Acceptance Criteria

- [x] Release owner decisions are recorded with rationale for namespace, license and distribution target.
- [x] Preview is explicitly approved or declined; if approved, restrictions and required disclosures are recorded and preview acceptance is separated from M5.
- [x] ADR-008 status and release checklist accurately reflect the decisions.
- [x] No publication/deployment action occurs under this task.

# Implementation Notes

On 2026-11-29 the release owner approved `@cenzwong/infrazero@0.1.0` on npm under MIT, with SemVer and a changelog, and declined a restricted preview. The scope identifies the intended publisher, npm supplies standard package tooling, and MIT permits broad reuse of the first-party library. The manifest stays private pending release authorization. ADR-008 remains proposed while npm rollback and release assurance are open. No publication, deployment or namespace registration occurred.

# Validation

- `mise exec -- node -e` manifest assertions passed for the approved name, version, license and private flag. The MIT license text is present at the repository root.
- Board schema/dependency validation and local Markdown path checks passed after updating the task index. `git diff --check` passed for tracked edits.
