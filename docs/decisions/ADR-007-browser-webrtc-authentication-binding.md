# ADR-007: Bind browser authentication to the owning WebRTC connection

- Status: proposed
- Date: 2026-11-28
- Decision owner: InfraZero maintainers

## Context

`TransportConnection.peerId` is provider metadata, not identity. TASK-007's first-party transport adapter wraps a bare `RTCDataChannel`, so it cannot itself prove which `RTCPeerConnection` owns that channel or read the connection's DTLS certificate. The handoff and [security requirements](../SECURITY.md) require authenticated identity to be bound to the actual live transport before application handlers run.

The current [WebRTC specification](https://www.w3.org/TR/webrtc/) exposes `RTCPeerConnection.sctp`; `RTCSctpTransport.transport` is the DTLS transport used by all SCTP data channels on that peer connection. Once DTLS reaches `connected`, `RTCDtlsTransport.getRemoteCertificates()` returns the remote certificate chain in DER form. The [WebRTC Statistics specification](https://www.w3.org/TR/webrtc-stats/) marks `RTCTransportStats.remoteCertificateId` optional. Initial Chrome 159 research cross-checked certificate stats, but packed Safari 27.0.1 reported `remote-certificate-id-missing`; WebKit also has a conformance failure for this field in [issue 289121](https://bugs.webkit.org/show_bug.cgi?id=289121). See the [browser evidence](../research/REFERENCES.md#browser-webrtc-channel-binding-probe-2026-11-28).

The local Chrome 159 probe used two data-only peer connections, two channels per connection, and no ICE servers. It observed that channel IDs matched their `data-channel` stats identifiers, each peer connection exposed one connected SCTP/DTLS transport, and a SHA-256 digest of a certificate in `getRemoteCertificates()` matched the `remoteCertificateId` fingerprint for that connection. For each peer's one matching transport-stat record, the `localCertificateId` fingerprint also matched the opposite peer's remote-certificate fingerprint. This is one-browser local-pair evidence only.

## Proposed decision

Introduce a direct-WebRTC provider facade that is created with a consumer-owned, data-channel-only `RTCPeerConnection` but does not create peer connections, select ICE servers, signal or discover peers. The facade, rather than callers independently pairing arbitrary objects, creates outbound data channels and subscribes to that same peer connection's inbound `datachannel` events. It wraps those channels as `TransportConnection`s and exposes a provider-specific method to obtain reciprocal certificate fingerprints from that owning peer connection.

The binding operation must:

1. Require that the peer connection has no RTP transceivers, and require `peerConnection.sctp` and its DTLS transport to exist and be `connected`.
2. Require `getRemoteCertificates()` to exist and return a non-empty chain. Hash the returned certificates with Web Crypto SHA-256. Parse exactly one unique SHA-256 fingerprint from current local SDP and current remote SDP. Require the remote SDP fingerprint to match a hash from the connected transport's remote certificate chain.
3. Fail closed on missing or ambiguous SDP fingerprints/certificates, malformed fingerprints, a remote SDP/certificate mismatch, unsupported runtime behavior, a failed/closed DTLS transport or inconsistent channel/peer state. Never treat signaling metadata or an SDP fingerprint by itself as proof of identity.
4. Return a certificate fingerprint as connection-binding evidence, never as an InfraZero identity or authorization grant. The identity proof and invitation scope remain a separate TASK-012 responsibility.
5. Complete before any application request or event handler is invoked. Do not send application data while identity binding is pending or rejected.

Because all data channels on the bound `RTCPeerConnection` share its SCTP/DTLS transport, the authentication scope is the peer connection. Applications that need different identities or authorization scopes must use separate peer connections unless a later reviewed multiplexing design states otherwise.

## Alternatives considered

- **Keep accepting an arbitrary channel and separately supplied peer connection:** rejected for the secure provider because browser JavaScript exposes no public owner property on `RTCDataChannel`; data-channel IDs can collide across peer connections, so a stats-ID match cannot alone prove object ownership.
- **Trust a peer ID, room ID, SDP fingerprint or signaling record:** rejected. Provider labels are not identities and signaling is untrusted. The remote SDP fingerprint is checked against the connected transport's remote certificate after the browser establishes DTLS; the application still binds that certificate to the expected cryptographic identity.
- **Require optional transport certificate stats:** rejected as a runtime prerequisite because Safari 27.0.1 exposed a connected DTLS transport and remote certificate but omitted `remoteCertificateId`. Stats may remain an independent diagnostic cross-check, but authentication does not depend on them.
- **Treat DTLS encryption as service authorization:** rejected. The remote certificate fingerprint must be linked to InfraZero's persistent cryptographic identity by the authentication protocol and an invitation.
- **Disable identity binding for the direct provider:** rejected for authenticated operations; fail closed instead.

## Consequences

- The generic transport API remains provider-neutral; the binding capability is exposed only by the direct browser WebRTC provider.
- TASK-012 implemented this provider boundary. TASK-043 replaced the stats-ID prerequisite with active-SDP/live-certificate comparison after reproducing the Safari failure. The updated exact packed artifact passed the local authenticated calculator flow in Safari 27.0.1 and Chrome Canary 160.0.8189.0; these same-host manual-SDP runs do not close the independent security review, lifecycle, or advertised-browser gates. Keep this ADR proposed until those gates pass.
- `getRemoteCertificates()` is read only after DTLS connects, so the application protocol must keep all application handlers and sensitive payloads gated until identity proof succeeds. WebRTC's DTLS fingerprint verification authenticates the certificate presented on this connection, not the application's stable identity.
- The Chrome 159 stats probe remains historical research evidence. TASK-043's Chrome Canary 160.0.8189.0 and Safari 27.0.1 packed-consumer runs establish only local behavior on those exact builds; they do not establish compatibility across broader browser versions, signaling providers, cross-network routes or relayed deployments.
- User steering confirms that channel binding is mandatory and no configuration may bypass it. The TASK-043 Safari defect is accepted as resolved for the reproduced case; both Chrome Canary 160 and Safari 27.0.1 packed local flows passed. This does not mark the ADR accepted or establish a supported version range.
- TASK-050's local Safari 27.0.1 pairing harness reported PASS for identity rotation/fresh invitation, disconnect/reconnect/fresh session, revocation, expiry, replay/proof/certificate rejection and unauthorized RPC non-dispatch. It used local manual SDP and no ICE servers. Chrome Stable 158.0.8127.89 passed the rebuilt local lifecycle harness with runtime-local budgets. Independent review and complete supported-browser evidence remain unfulfilled, so this ADR remains proposed.

## Validation criteria for acceptance

- Cross-browser tests prove that a provider-created and provider-received channel is bound to the same owning peer connection's live local and remote DTLS certificate fingerprints; mismatched owner/channel inputs are impossible through the public secure-provider API or fail closed.
- The SHA-256 fingerprint in current remote SDP matches a SHA-256 digest of the connected DTLS transport's remote certificate chain; the opposite peer independently observes the reciprocal local/remote fingerprints.
- No application handler runs before the identity proof completes; missing certificates, invalid identity signatures, stale/changed bindings, disconnects and unsupported browser APIs reject before dispatch.
- Authentication key rotation and DTLS reconnection invalidate the prior connection authorization and require a new binding proof.
- Disconnect, reconnect, session expiration, revocation, replay rejection, unauthorized RPC non-dispatch and certificate mismatch/missing-certificate cases pass in the advertised stable Chrome and Safari channels; exact versions and environments are recorded.
- The direct WebRTC transport and identity flow are verified in every browser in the explicitly bounded support matrix. Physical-device and cross-network claims require corresponding topology evidence.
- An independent security reviewer approves the binding method and records review of the exact source revision. Automated tests alone cannot satisfy this criterion; until all criteria pass, this ADR remains proposed and unsupported secure-provider behavior fails closed.

## Reversibility

The provider-specific facade is internal until its security and browser compatibility criteria pass. The generic `TransportConnection` contract is not changed by this proposal. A failed cross-browser or object-association test may reject the facade and require an alternative reviewed channel-binding method.
