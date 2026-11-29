---
id: TASK-012
title: Implement secure browser peer identity and pairing
priority: critical
created: 2026-11-27
depends_on: [TASK-005, TASK-007, TASK-011, TASK-038]
labels: [P1, E1.2, identity, security]
---

# Goal

Authenticate a peer and bind a scoped invitation to the actual established browser connection before any application handler runs.

# Context

Implement this against InfraZero's current codec and transport APIs. PocketDB is a downstream WIP consumer: do not copy its source, require a clean PocketDB baseline, or make its migration tests a prerequisite. Follow the handoff's identity model and the proposed [ADR-007](../../docs/decisions/ADR-007-browser-webrtc-authentication-binding.md). TASK-038 established one-browser evidence for a facade owned by the consumer's `RTCPeerConnection`; it did not prove cross-browser support. The generic `TransportConnection.peerId` is untrusted, and its bare-channel adapter does not provide authenticated binding.

# Scope

- Add browser-only `src/identity.ts` and `src/pairing.ts` entry points within the existing root library; do not create a new package. Define exported types/functions in the task implementation and document them in `docs/SECURITY.md` and `docs/PROTOCOL.md`.
- Use Web Crypto ECDSA P-256/SHA-256 for identity keys; keep the private key non-extractable and calculate the stable public identity fingerprint as SHA-256 over exported SPKI bytes. Add only the browser identity persistence needed by this contract in `src/identity-store.ts`: a small IndexedDB-backed named identity store that stores cloned `CryptoKey`s without exporting private key bytes. Do not add a generic storage module or claim protection from same-origin script compromise, browser profile loss, quota eviction or user data deletion.
- Define a versioned invitation with a random identifier, inviter public identity, optional expected peer identity, a non-empty sorted/unique list of opaque service/operation capability strings, issued/expiry timestamps, a cryptographically random 256-bit bearer secret, and an inviter signature over the canonical bounded representation. Invitation issuer state is in-memory and supports revocation and single successful use. Reject malformed, expired, not-yet-valid, revoked, consumed, wrong-issuer, wrong-peer and out-of-scope invitations.
- Define the exact `authenticate` challenge/proof payloads in `docs/PROTOCOL.md`. Use `encodeEnvelope` for canonical transcript bytes with explicit protocol/domain labels; include both stable identities, both live connection certificate fingerprints, fresh nonces from both peers, invitation identifier/scope/expiry and the pairing protocol version. Use ECDSA signatures to prove each identity and HMAC-SHA-256 with the invitation bearer secret to prove capability possession. Do not invent cryptographic primitives or trust a peer label, SDP/signaling field, invitation JSON field without signature verification, or DTLS encryption as authorization.
- Add a peer-connection-owned browser WebRTC facade in `src/webrtc-peer.ts` only as needed to ensure every authenticated channel is created by the bound `RTCPeerConnection` or received from that connection's `datachannel` event. Require a data-channel-only peer connection so its SCTP DTLS stats cannot be confused with RTP transports. The facade must expose no API that accepts an arbitrary channel plus a separately supplied peer connection. Keep signaling, peer discovery, ICE configuration and peer-connection creation under the consumer's control.
- The pairing API must own the authentication exchange over that bound transport and resolve an authenticated session only after mutual proofs pass. The session exposes the verified remote identity, granted scope and a per-operation `assertAuthorized` check. This ticket does not add RPC/event handlers; the raw generic transport remains unauthenticated, and TASK-013 must ensure protected application handlers cannot be installed or reached before the session resolves. Fail closed and clean listeners/timers on timeout, malformed/out-of-order messages, invalid proof, disconnect, expiry or revocation. Authenticate at most once per invitation.
- Keep non-WebRTC adapters unsupported for authenticated pairing unless they independently provide the same reviewed live-connection binding capability; do not retrofit an unverified binding into TASK-009 or TASK-010 in this task.
- Add unit tests for deterministic transcript encoding/state transitions and browser integration regressions for the relevant `AUTH-01`–`AUTH-15` cases in `docs/SECURITY.md`. Test that every rejection happens before the authenticated-session promise resolves. TASK-013 owns protected-handler installation and dispatch assertions because TASK-012 does not implement application handlers.

# Acceptance Criteria

- [x] Web Crypto identity creation, public-key import, stable fingerprint and ECDSA signing/verification work with an external verification known-answer vector and round-trip tests; the non-extractable identity survives closing/reopening the IndexedDB-backed store, and no private key export path is exposed.
- [x] A valid, inviter-signed invitation authenticates only its expected peer (when set), declared capabilities, and unexpired single-use issuer record; scope, identity and expiry tampering is rejected.
- [x] The challenge/proof transcript binds both identities, both live WebRTC DTLS certificate fingerprints, both nonces, invitation scope/expiry and pairing protocol version; replay on a different connection or fresh handshake is rejected.
- [x] The secure WebRTC facade makes owner/channel mismatch impossible through its public API, rejects peer connections with RTP transceivers, and fails closed on missing/closed DTLS transport, missing or ambiguous stats, or missing certificates.
- [x] Expired, replayed, revoked, malformed, altered-proof, wrong-peer, out-of-order and disconnected flows reject; no authenticated session is returned. TASK-013 owns the application-handler call-count assertion at dispatch.
- [x] Invitation capability secrets, signatures and private-key material are absent from public errors, logs, static assets and documented examples. Identity storage limitations and the same-origin threat boundary are documented.
- [x] Direct WebRTC supported-browser evidence and explicit limitations are recorded. Other providers remain unsupported for authenticated pairing until their own binding regressions pass.

# Implementation Notes

Do not claim identity binding for an adapter until the adapter-specific test demonstrates it. Keep ADR-007 proposed until the remaining lifecycle and release gates pass; ADR-004 records the implemented transcript and current evidence. PocketDB migration, Node.js, Bare and Holepunch are outside this ticket.

The owner reserves an invitation before awaiting the first handshake message. Concurrent owner-side attempts using the same invitation reject while one attempt is pending; a failed attempt releases its reservation, while one successful attempt consumes the invitation.

# Validation

Run `mise exec -- pnpm check`; run the identity/pairing unit suite and the two-peer browser harness using independent peer connections with no ICE servers. Record browser/runtime versions, positive authentication, the negative-path matrix, zero authenticated sessions on all rejections, and any browser API incompatibility. The browser harness must exercise the public facade and cannot use a test-only path that bypasses its channel ownership check. Application-handler call-count checks remain with TASK-013. PocketDB installation/build/test status is not part of this validation.

### Evidence recorded 2026-11-28

- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` passed on 2026-11-28 after implementation and test updates: format check, lint (one informational Biome style suggestion), typecheck, 6 Vitest files / 47 tests, and TypeScript build. The tests include the RFC 6979 Appendix A.2.5 P-256/SHA-256 vector, SHA-256 `abc` fingerprint vector, deterministic pairing transcript encoding, and rejection of concurrent owner handshakes on one invitation.
- The public-facade two-peer pairing harness passed in Chrome Canary `159.0.0.0` and Safari `27.0.1` on 2026-11-28. Both used local SDP exchange in-page and `iceServers: []`. Both rendered `result: PASS`, verified IndexedDB identity survival across store reopen, mutual identity and live certificate binding, scoped authorization, expiry of active sessions, and active revocation/disconnect.
- Both final browser runs rejected replayed, expired and malformed invitations; altered ECDSA proof, altered HMAC capability proof and altered certificate fingerprint; wrong peer and out-of-order proof; missing and closed DTLS transport, missing and ambiguous stats, and absent remote certificates; disconnect and revocation during a pending handshake. The harness confirms both owner and guest settle rejected for paired negative cases before a session resolves. It also rejects RTP transceivers and undeclared capabilities.
- Chrome `159.0.0.0` channel-binding probe evidence is recorded in [REFERENCES.md](../../docs/research/REFERENCES.md#browser-webrtc-channel-binding-probe--2026-11-28); Safari pairing verifies the facade authentication flow in a second browser but does not independently record the detailed channel-stat fields captured by that probe.
- Limitations: local SDP-only pairs do not demonstrate public signaling, NAT traversal, relay/TURN operation or internet reachability. Browser evidence covers only these exact Chrome Canary and Safari versions. No application handler/RPC is implemented here; TASK-013 owns dispatch gating and handler-call assertions. IndexedDB identity is vulnerable to same-origin script compromise, profile loss and eviction; inviter revocation/use state is in memory.

### Binding implementation follow-up — TASK-043

The earlier browser matrix exercised missing and ambiguous transport stats because the initial implementation required `remoteCertificateId`/`localCertificateId`. TASK-043 reproduced Safari 27.0.1 omitting optional `remoteCertificateId` and replaced that prerequisite with active local/remote SDP fingerprint parsing plus a hash comparison against the connected transport's remote certificate chain. The current browser harness now rejects missing/ambiguous local SDP fingerprints, remote SDP/certificate mismatch, missing certificates, and unavailable/closed DTLS. See [TASK-043](TASK-043-diagnose-packed-safari-pairing-failure.md) and [ADR-007](../../docs/decisions/ADR-007-browser-webrtc-authentication-binding.md). This follow-up preserves the original historical test evidence while describing the current regression contract.
