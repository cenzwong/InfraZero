---
id: TASK-053
title: Obtain independent browser security review
priority: critical
created: 2026-11-28
depends_on: [TASK-044, TASK-046, TASK-050, TASK-051, TASK-052]
labels: [P4, E4.2, security, independent-review, external-dependency]
---

# Goal

Obtain a separate, evidence-backed security review of the InfraZero browser core and approved connectivity configuration before M5 general browser release approval.

# Context

The current `docs/SECURITY-REVIEW.md` is an engineering-agent source review, not independent sign-off. SR-02 and M5 require an independent reviewer. The implementer must not self-certify this task, accept residual risk on behalf of the release owner, or mark ADR-007 accepted.

Relevant findings: SR-01 through SR-06. References: TASK-044, TASK-046, TASK-050–052, ADR-003, ADR-004, ADR-007 and SECURITY.md.

# Scope

- Reviewer inspects the pinned source revision, package dependency graph, security model, provider configuration and evidence mapped to each SR finding.
- Review identity/pairing/channel binding, replay, lifecycle/rotation, RPC authorization/cancellation, resource budgets, diagnostics/data handling, provider/signaling/ICE privacy and failure assumptions.
- Record reviewer identity/role, exact revision, scope, methods, findings, severity, remediation or explicit risk owner/disposition, and retest evidence.
- Update ADR-003/004/007, SECURITY-REVIEW.md, BROWSER-MATRIX.md and TASK-022 based on reviewer findings.

## Non-goals

- This task does not publish, deploy, or itself authorize M5.
- An engineering-agent review, green test suite or owner acknowledgement is not a substitute for independent review.

# Acceptance Criteria

- [ ] An independent reviewer is named and separate from the implementation author.
- [ ] Reviewer records exact source revision, reviewed scope, evidence, findings and rationale for each disposition.
- [ ] Mandatory findings are fixed and independently retested or accepted by the authorized risk owner with explicit rationale; no mandatory control is bypassed.
- [ ] ADR-007 status changes only if its validation criteria and reviewer requirements pass.
- [ ] M5 remains open if review scope/evidence is incomplete or a mandatory finding is unresolved.

# Implementation Notes

**External dependency:** no independent reviewer is assigned in the current project record. Keep this task blocked until the release owner assigns a qualified reviewer. The engineering agent may prepare evidence but cannot satisfy the independent-review acceptance criterion.

The owner requested a GPT Sol engineering review. The local engineering follow-up is recorded in [SECURITY-REVIEW.md](../../docs/SECURITY-REVIEW.md#engineering-follow-up--2026-11-29). Independent sign-off remains open. TASK-050 is complete and TASK-052 physical-network evidence remains a prerequisite.

# Validation

- Preserve reviewer report or a review record linked to the exact revision.
- Run only the retests required by findings; list exact commands/results and distinguish engineering evidence from reviewer sign-off.
