---
id: TASK-038
title: Specify browser WebRTC channel binding for authentication
priority: high
created: 2026-11-28
depends_on: [TASK-005, TASK-007]
labels: [P1, E1.2, research, security, browser]
---

# Goal

Define an evidence-backed way for InfraZero authentication to bind a peer proof to the actual live browser WebRTC connection, or document that the binding cannot currently be established safely.

# Context

`TransportConnection.peerId` is explicitly untrusted provider metadata. TASK-007 wraps a caller-supplied `RTCDataChannel` and deliberately does not own or expose its `RTCPeerConnection`. [The security requirements](../../docs/SECURITY.md#provider-specific-policy) require direct WebRTC authentication to bind to the live peer connection and reviewed DTLS fingerprint data. The WebRTC stats object model and channel-to-transport association must be verified from primary specifications and the supported browser, not inferred from a display label or signaling record.

# Scope

- Inspect the current WebRTC and WebRTC Statistics specifications and official browser documentation for certificate fingerprint availability, `RTCDataChannel` identity and the association between a channel and its DTLS transport.
- Build a disposable local browser probe using two `RTCPeerConnection` instances with no ICE servers; record the exact stats fields and whether the data-channel-to-certificate relationship is unambiguous.
- Threat-model caller-supplied or signaling-supplied fingerprints, mismatched peer/channel pairs, renegotiation, missing stats and provider APIs that hide the underlying connection.
- Write a proposed ADR that chooses a minimal provider binding capability or explicitly rejects unsupported binding. State the trust source, API boundary, failure behavior, browser compatibility evidence and acceptance tests needed before TASK-012 implementation.
- Do not implement identity, authentication, signaling or a production binding API in this research ticket.

# Acceptance Criteria

- [x] The specification and browser evidence support every claimed mapping from live channel to certificate fingerprint, or the ADR records the binding as unsupported with a concrete next decision.
- [x] A proposed ADR records alternatives, threat boundary, fail-closed behavior, supported browser evidence, limitations and validation criteria.
- [x] The ADR does not treat `peerId`, an application-supplied label, an untrusted signaling value or encrypted transport alone as authenticated identity.
- [x] TASK-012 depends on this completed design spike and names the concrete implementation surface and validation criteria. Keep the ADR proposed until TASK-012 proves the design in implementation and security tests.

# Implementation Notes

This is an evidence-gated research spike. No result is assumed in advance. Keep Bare, Holepunch, Node.js, Trystero and PeerJS decisions independent; this ticket is about the direct browser WebRTC path only.

The W3C platform mapping supports a provider facade bound to the consumer-owned `RTCPeerConnection`: all data channels on that peer connection share its SCTP transport, and the SCTP transport exposes its DTLS transport. Once DTLS is connected, the DTLS transport exposes the remote certificate chain. The application must still bind that certificate to the expected long-lived InfraZero identity and withhold application handlers until proof succeeds. ADR-007 proposes this boundary; it is not yet accepted because cross-browser/security-path tests remain outstanding.

# Validation

Validation performed on 2026-11-28:

- Reviewed [W3C WebRTC](https://www.w3.org/TR/webrtc/), [W3C WebRTC Stats](https://www.w3.org/TR/webrtc-stats/), and MDN [RTCDtlsTransport](https://developer.mozilla.org/en-US/docs/Web/API/RTCDtlsTransport) / [RTCTransportStats](https://developer.mozilla.org/en-US/docs/Web/API/RTCTransportStats).
- Served the checkout with `python3 -m http.server 4176 --bind 127.0.0.1`; opened `http://127.0.0.1:4176/tests/browser/channel-binding-probe.html` in Chrome `156.0.0.0` on macOS — PASS. Both local peer connections with `iceServers: []` exposed two channel IDs matching their stats identifiers, one connected SCTP/DTLS transport, `getRemoteCertificates()`, and a remote-certificate SHA-256 digest matching the transport stats fingerprint.
- This does not establish cross-browser, cross-network, signaling, identity-authentication or pre-DTLS application-payload security behavior. The certificate and fingerprint values were not retained.
- Extended the disposable probe to match each `RTCTransportStats.remoteCertificateId` fingerprint to the owning peer connection's `RTCSctpTransport.transport.getRemoteCertificates()` chain, then compare the same stats record's `localCertificateId` fingerprint to the opposite peer's remote fingerprint. Opened `file:///Users/cenzwong/Projects/InfraZero/tests/browser/channel-binding-probe.html` in Chrome `159.0.0.0` on macOS on 2026-11-28 — PASS: exactly one matching transport record per data-only peer connection and opposite local/remote fingerprints matched. This does not validate peer connections with media/transceivers or other browsers; the facade must reject missing or ambiguous candidate stats.
- Updated ADR-007, TASK-012's dependency and concrete implementation contract, the security/transport docs and this evidence record. All state and claims are still subject to repository validation; ADR-007 remains proposed.
