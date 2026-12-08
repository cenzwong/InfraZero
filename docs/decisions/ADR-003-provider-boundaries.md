# ADR-003: Provider and transport boundaries

- Status: accepted
- Date: 2026-11-28
- Decision owner: InfraZero maintainers

## Context

PocketDB separates transport from discovery/signaling and has native WebRTC plus discovery support. The handoff names Trystero and PeerJS adapters but requires compatibility evidence and avoids conflating transport with discovery.

## Decision

Keep byte transport, peer discovery, signaling, ICE configuration, connection establishment and provider lifecycle as distinct provider-agnostic interfaces. Direct WebRTC remains the dependency-free reference path. Manual SDP remains available for local development and debugging. InfraZero Core selects no mandatory centralized discovery or signaling service, and can be used without a discovery/signaling provider when the application supplies connection negotiation.

Trystero and PeerJS are optional candidates evaluated independently under TASK-048 and TASK-049. Neither package, relay, PeerServer, STUN nor TURN service becomes a core dependency. A provider is supported only after its exact infrastructure/privacy/availability assumptions, lifecycle, and InfraZero live-channel identity binding are tested. User-selected architectural direction is accepted; provider support claims and general browser-to-browser connectivity remain unvalidated.

## Alternatives considered

- Couple one discovery provider directly into core: simpler initially but makes application logic provider-dependent.
- Promise universal adapter equivalence: rejected until measured; data semantics, identity binding and signaling differ.
- Adopt all candidate providers unconditionally: rejected because dependencies and signaling operations are not yet validated.

## Consequences

The core remains usable without mandatory centralized infrastructure. Some application-selected providers may depend on public relays, PeerServer, STUN or TURN, with corresponding privacy, availability and operational trade-offs. These are explicit application policy, not InfraZero trust anchors. PeerJS identifiers and Trystero identity/fingerprint claims do not substitute for InfraZero authentication. The direct WebRTC transport and authentication have local same-host Chrome Canary 160 and Safari 27.0.1 packed-consumer evidence; no automated discovery/signaling configuration or cross-network reachability has been validated yet.

## Validation evidence

TASK-006–008 and TASK-032 validate the transport/lifecycle base; TASK-012/013/043 validate local direct WebRTC authentication and application flows. TASK-047 adds optional typed discovery, signaling, ICE, connection and provider ownership contracts at the root export. Its in-process fixture tests creation, routing, connection lifecycle, failure, cancellation and cleanup; they do not validate a real provider. A generic connection type preserves a provider's `BoundWebRTCConnection` for the existing pairing API; provider metadata does not authenticate it. TASK-048 defers Trystero after an additional data channel disconnected the tested local peers; [the research record](../research/TRYSTERO-027.md) gives the pin, experiment and limits. TASK-049 defers PeerJS over added-channel ownership; TASK-062 corrected the initial serialized pairing test and locally validated a separate-connection candidate; [its record](../research/PEERJS-155.md) preserves the observed failure and limits. Cross-device/network validation is tracked separately by TASK-052. No provider support claim is approved by this ADR alone.

## Known limitations

TASK-062's separate-connection approach uses an optional PeerJS signaling adapter and an independently owned InfraZero peer connection; its packed local evidence is in [the browser matrix](../BROWSER-MATRIX.md). The application's signaling connection and the separate InfraZero connection may each need explicit ICE/TURN configuration. This implementation does not select a default provider or accept the public PeerServer for release.

The owner selected private PeerJS signaling and TURN for TASK-052 validation. Both WebRTC legs selected relay candidates in the local container rehearsal. Exact endpoints, physical networks and independent review remain open. See [TASK-052](../../board/blocked/TASK-052-validate-reference-connectivity-across-devices-and-networks.md).

The selected application configuration, relay operations/privacy assumptions, exact ICE/TURN policy, cross-device/network tests, and clean-consumer signaling test remain unresolved release gates. Browser support claims remain exact-version-only until tested. Bare and Holepunch decisions are independent and are not affected by this ADR.

## Validation criteria for acceptance

- Define and contract-test separate discovery, signaling, ICE, connection and lifecycle interfaces with no required provider.
- Record exact optional provider and transitive dependency versions and licenses.
- Run separate-context tests and cross-device/network tests for the selected reference configuration, including the direct-connect-unavailable/relay case.
- Document user-selected provider availability/privacy limitations; no mandatory default is introduced.
- Run the shared transport contract suite and record unsupported semantics.

## Reversibility

Internal interfaces are reversible before public API stabilization; defer package splits until contracts settle.
