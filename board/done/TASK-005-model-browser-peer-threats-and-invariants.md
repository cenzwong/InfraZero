---
id: TASK-005
title: Model browser peer threats and security invariants
priority: critical
created: 2026-11-27
depends_on: []
labels: [P1, E1.2, security, research]
---

# Goal

Define the minimum security invariants and negative-path verification for the browser communication MVP.

# Context

Handoff sections 12 and 28 require authenticated peer identity, scoped invitations, bounded messages and request protection. PocketDB has challenge/proof peer binding and expiry/revocation tests; the channel binding and per-adapter guarantees must be revalidated during extraction.

# Scope

- Map assets, trust boundaries, attacker capabilities, invitation/identity lifecycle, signaling-provider trust, message parsing and RPC resource use.
- Specify identity-to-actual-peer/channel binding, capability scope, expiry, replay/revocation, size/depth/concurrency limits, structured failures and secret handling.
- Map each invariant to a test case and identify provider-specific gaps.
- Update ADR-004 from proposed only if maintainers accept the concrete protocol/security design.

# Acceptance Criteria

- [x] `docs/SECURITY.md` contains a browser MVP threat model, invariants, non-goals and residual risks.
- [x] Every invariant maps to one or more explicit unit/integration regression cases.
- [x] No unauthenticated request can reach a registered handler in the proposed sequence.
- [x] Unknown adapter binding guarantees are marked fail-closed or unsupported.

# Implementation Notes

Added explicit attacker capabilities and assets, assumptions, protected request sequence, eight fail-closed invariants with named planned unit/integration cases, provider-specific binding policy, and residual risks. Updated ADR-004 evidence while keeping its status proposed because the generic protocol design has not been accepted. No PocketDB security code or tests were copied; donor behavior is cited only as a test-design reference.

# Validation

Reviewed handoff sections 12, 13 and 28; PocketDB peer authentication, invitation and remote-host source; and the named donor regression cases. No InfraZero runtime/security test was run or is claimed. Validate documentation links and task metadata before moving to done.
