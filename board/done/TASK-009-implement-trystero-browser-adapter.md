---
id: TASK-009
title: Implement the approved Trystero browser adapter
priority: high
created: 2026-11-27
depends_on: [TASK-004, TASK-008, TASK-014]
labels: [P1, E1.1, adapter, browser]
---

# Goal

Implement Trystero integration only if TASK-004 confirms it meets browser MVP, security and clean-client signaling requirements.

# Context

The handoff proposes Trystero; the provider spike decides whether it is supportable. Do not make this dependency part of portable core.

# Scope

- Keep provider code behind the agreed transport/discovery boundary.
- Bind authenticated identity to the actual peer connection; fail closed if binding cannot be established.
- Document selected version, license, signaling and ICE/TURN behavior, privacy/availability assumptions and configuration.
- If the spike rejects Trystero, close this task with the linked decision and do not create a package or add a dependency.

# Acceptance Criteria

- [x] An evidence-backed decision defers Trystero with no code or dependency added; the adapter is unsupported until independent-context connect/message/disconnect/reconnect and auth-binding tests pass.
- [x] No browser adapter code or native runtime code was added.
- [x] Trystero signaling/relay, ICE/STUN and operational limitations are documented.

# Implementation Notes

Provider inclusion remains conditional on a later explicit decision after clean-client signaling, external service/privacy policy and independent-context channel-binding evidence pass. [ADR-003](../../docs/decisions/ADR-003-provider-boundaries.md) records the deferral; [COMPATIBILITY.md](../../docs/COMPATIBILITY.md) records the current supported/unsupported boundary. The existing direct WebRTC path remains the low-level browser reference and uses local SDP only in its harness.

# Validation

**Disposition and evidence (2026-11-28):** deferred; no provider code, dependency or package was added. [TASK-004](TASK-004-evaluate-browser-discovery-adapters.md) reviewed Trystero `0.27.0`, its public Nostr signaling relays and STUN defaults, and recommends keeping it unsupported until independent-context transport and channel-binding tests and a clean-client signaling policy exist. InfraZero's direct WebRTC/authentication work now has local Chrome Canary 159 evidence, but it does not resolve Trystero's signaling, privacy, availability or adapter-specific identity-binding gates. This ticket closes as an evidence-backed deferral; a future inclusion effort must reopen scoped work after those gates are resolved. No Trystero runtime test was run because no adapter was selected for implementation.
