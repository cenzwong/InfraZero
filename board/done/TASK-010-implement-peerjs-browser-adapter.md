---
id: TASK-010
title: Implement the approved PeerJS browser adapter
priority: high
created: 2026-11-27
depends_on: [TASK-004, TASK-008, TASK-014]
labels: [P1, E1.1, adapter, browser]
---

# Goal

Implement PeerJS integration only if provider and source evidence confirm it meets the InfraZero browser MVP contract.

# Context

w3dding-frame directly uses PeerJS in `src/App.tsx`; PocketDB has its own transport/discovery boundaries. The pinned [w3dding-frame checkout](../../docs/research/REFERENCES.md#w3dding-frame) is available locally. PeerJS adapter validation uses an independent test harness and its own source and license evidence.

# Scope

- Keep PeerJS behind the agreed provider interface.
- Verify peer identity/channel binding, binary data semantics, limits, disconnect/reconnect, signaling defaults, license and version.
- If rejected by TASK-004 or source audit, record the decision and create no dependency/package.

# Acceptance Criteria

- [x] An evidence-backed decision defers PeerJS with no code or dependency added; the adapter is unsupported until independent-context connect/message/disconnect/reconnect and auth-binding tests pass.
- [x] No browser adapter code or native runtime code was added, and provider limitations are documented.
- [x] Any later w3dding-frame migration remains a separate consumer task with its own pinned-source and regression requirements.

# Implementation Notes

The inspected upstream source sends URL or ArrayBuffer playlist entries; it does not prove safe generic framing or authentication. Provider inclusion remains conditional on a later explicit decision after clean-client signaling, external service/privacy policy and independent-context channel-binding evidence pass. [ADR-003](../../docs/decisions/ADR-003-provider-boundaries.md) records the deferral; [COMPATIBILITY.md](../../docs/COMPATIBILITY.md) records the current supported/unsupported boundary.

# Validation

**Disposition and evidence (2026-11-28):** deferred; no PeerJS adapter code, dependency or package was added. [TASK-004](TASK-004-evaluate-browser-discovery-adapters.md) reviewed PeerJS `1.5.5` and its public PeerServer and Google STUN defaults; the w3dding-frame pin and connection-object hooks do not prove InfraZero-compatible signaling or identity binding. InfraZero's local direct WebRTC/authentication harness does not establish PeerJS adapter behavior, self-hosted-server policy or independent-context reachability. This ticket closes as an evidence-backed deferral. A future inclusion effort must first resolve public versus self-hosted signaling and run provider-specific contract, channel-binding and two-context tests. No PeerJS runtime test was run because no adapter was selected for implementation.
