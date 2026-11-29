---
id: TASK-029
title: Gate cross-runtime interoperability or gateway work
priority: low
created: 2026-11-27
depends_on: [TASK-036]
labels: [P9, E9.1, interoperability, conditional]
---

# Goal

Authorize a narrowly scoped runtime pair or gateway only when a real application requires it and evidence supports it.

# Context

Handoff section 26.10 treats cross-runtime scheduling, replication and gateways as conditional. Different transports do not imply transparent interoperability or failover.

# Scope

- Identify the consuming application and required runtime and transport pair. Use TASK-036 as the baseline. For a pair that uses Bare, require TASK-037. For a pair that uses a Holepunch component, require the relevant decision from TASK-028. Add the applicable dependencies to the pair-specific delivery tickets.
- Specify trust boundaries, identity mapping, protocol compatibility, availability/failure behavior and operational cost.
- Compare direct compatible transport with gateway; do not introduce a gateway by default.
- Produce an ADR and bounded work breakdown before implementation.

# Acceptance Criteria

- [ ] The ADR records a go, defer or no-go decision. A go requires a named application, accepted design, relevant runtime and provider evidence, and delivery tickets for end-to-end and failure tests. A defer or no-go records the missing evidence or unsuitable case.
- [ ] Supported runtime pairs and availability claims are limited to observed evidence.

# Implementation Notes

This is the last conditional programme gate, not a browser MVP dependency.

# Validation

Validate the trust and compatibility matrix against TASK-036 and evidence for the selected pair. For a go decision, link the follow-on implementation tickets that must pass before M9.
