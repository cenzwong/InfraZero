---
id: TASK-028
title: Evaluate Holepunch components independently of Bare
priority: low
created: 2026-11-27
depends_on: [TASK-020]
labels: [P8, E8.1, research, holepunch, non-blocking]
---

# Goal

Assess specific Holepunch networking/storage components as optional providers without treating them as a Bare runtime decision.

# Context

The handoff distinguishes Bare from Hyperswarm/Hypercore/Hyperbee/Hyperdrive/Autobase and says components may be used independently where compatible.

# Scope

- Select only components tied to a demonstrated workload; inspect exact versions, licenses, APIs, Node/Bare/browser compatibility, maintenance and operational model.
- Compare integration independently with Node.js and Bare where technically applicable.
- State whether a component can be consumed without Pear distribution or Bare; verify rather than infer.
- Produce a decision matrix; no dependency/package is added.

# Acceptance Criteria

- [x] Each evaluated component has separate compatibility/license/API evidence and workload rationale.
- [x] Bare and Pear are not assumed dependencies.
- [x] No adoption proposal is made; defer decision and separate ADR are recorded.

# Implementation Notes

Completed as a defer decision in `docs/research/HOLEPUNCH-COMPONENTS.md` and accepted `ADR-013`. Holepunch components are not dependencies and are not a prerequisite for or consequence of Bare adoption.

# Validation

Official API documentation and upstream package metadata were reviewed on 2026-11-28. No POC was run because no current InfraZero workload justifies installing a provider. No runtime, browser support, interoperability, security, or performance claim is made. Exact package snapshots, licenses, API fit and remaining evidence needs are recorded in the research document.
