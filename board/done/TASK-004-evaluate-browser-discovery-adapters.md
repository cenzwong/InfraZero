---
id: TASK-004
title: Evaluate browser discovery adapters and signaling defaults
priority: critical
created: 2026-11-27
depends_on: []
labels: [P1, E1.1, research, networking]
---

# Goal

Determine which browser discovery/connection providers can satisfy the InfraZero MVP contract and how a clean browser consumer obtains signaling configuration.

# Context

Handoff sections 10 and 26 require Trystero and PeerJS evaluation. PocketDB has discovery abstractions and browser harnesses. The pinned [w3dding-frame checkout](../../docs/research/REFERENCES.md#w3dding-frame) is available locally and directly creates PeerJS peers. Its code is evidence of application usage. Test provider compatibility independently.

# Scope

- Pin candidate versions and record licenses, browser support, API semantics, discovery/signaling/ICE/TURN dependencies, service defaults, data channel behavior and peer identity binding hooks.
- Evaluate direct WebRTC as the reference path and compare whether either library can meet the same channel-binding and signaling constraints. No duration estimate is baselined; bound the investigation to the evidence needed for the acceptance criteria.
- Define a reproducible two-independent-context experiment for connect, bounded bytes, auth binding, disconnect and reconnect.
- Run experiments only where tooling and network permit; separate tested from documentation-only findings.
- Recommend support both, one, or defer each; avoid selecting a public dependency based on name or popularity.

# Acceptance Criteria

- [x] Compatibility matrix reports candidate version, evidence source, tested environment, signaling requirements, security binding and limitations.
- [x] Clean-client signaling/default setup is explicitly resolved or recorded as a release blocker.
- [x] An ADR update records recommendation and evidence; no dependency is added unless its MVP inclusion is justified.
- [x] Bare/Holepunch remain independent from browser adapter decisions.

# Implementation Notes

Reviewed official provider docs/source and exact candidate versions. Recommend evaluating Trystero 0.27.0 first for its room-based model and PeerJS 1.5.5 as a point-to-point alternative. Keep both unsupported and add neither dependency until each passes independent-context contract, authentication/channel-binding and signaling tests. The direct WebRTC API remains the handoff's lower-level reference path. The Trystero default depends on public Nostr relays and public STUN; the PeerJS default depends on public PeerServer and Google STUN. A provider default is documented, but no service configuration has been accepted for release. Clean-consumer signaling, network reachability and security binding are explicit release blockers. Bare and Holepunch decisions remain separate.

# Validation

Documentation/source review only; no browser or signaling experiment was run, no candidate package was added, and no runtime compatibility is claimed. The tested-environment field in `docs/COMPATIBILITY.md` records this explicitly. Sources, versions, browser target metadata and limitations are recorded in `docs/COMPATIBILITY.md` and `docs/research/REFERENCES.md`; `ADR-003` records the proposed candidate order and evidence gate. For any future tested candidate, use two independent browser contexts and capture exact versions, browser versions, signaling configuration, outcomes and failure cases. No external signaling claim is accepted from mocked tests alone.
