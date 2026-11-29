---
id: TASK-062
title: Resolve authenticated provider channel ownership
priority: high
created: 2026-11-28
depends_on: [TASK-047, TASK-048, TASK-049]
labels: [P4, E4.2, provider, security, research]
---

# Goal

Find and validate an application-usable optional provider configuration that preserves InfraZero's live-channel authentication, or record a reproducible blocker and next action.

# Context

TASK-048 and TASK-049 both deferred their providers after channel ownership or pairing failures. TASK-052 needs an approved reference configuration before its cross-device/network validation. See [Trystero evidence](../../docs/research/TRYSTERO-027.md), [PeerJS evidence](../../docs/research/PEERJS-155.md), [ADR-003](../../docs/decisions/ADR-003-provider-boundaries.md), [ADR-007](../../docs/decisions/ADR-007-browser-webrtc-authentication-binding.md), and the [security model](../../docs/SECURITY.md).

# Scope

- Reproduce the failures and compare narrowly scoped alternatives using the pinned provider sources and TASK-047 interfaces. Identify who owns each connection and data channel, negotiation, shutdown and authentication.
- Demonstrate a real provider configuration with separately owned, ordered byte channels and InfraZero mutual pairing bound to the live connection. Run the shared transport contract and positive and negative authentication cases, including certificate mismatch, unauthorized non-dispatch, disconnect and a fresh authenticated reconnect.
- Document exact source revisions, dependency/license tree, optional signaling and ICE/TURN configuration, availability/privacy assumptions, resource ownership and failure behavior. Keep the manual direct-WebRTC path and no mandatory signaling service.
- Add a minimal optional adapter only if the above evidence can be produced; do not add a package or dependency based on a hypothetical need. Do not weaken authentication, treat provider labels as identity, or silently take over another library's event handlers.
- Update ADR-003, the browser matrix, security review and TASK-052. If none can be validated, record exact experiments and move this task to blocked with a concrete unblock condition.

# Acceptance Criteria

- [x] A local candidate uses a separate owned channel and passes signaling, transport, pairing, negative-security and reconnect checks; its external-network and review limits are explicit.
- [x] Exact package/source pins, licenses, signaling/ICE choices, privacy and availability boundaries are recorded.
- [x] Direct WebRTC remains usable without a provider; no external service is mandatory.
- [x] `mise exec -- pnpm check`, the shared transport suite, clean package consumer and exact-version local browser harnesses pass.
- [x] TASK-052 and release documentation distinguish local evidence from cross-device/network and independent-review gates.

# Implementation Notes

The provider evaluations are observations of specific tested paths, not proof that all possible designs are impossible. A defer or failed experiment is not a supported reference configuration. Do not deploy a signaling or relay service under this task.

# Validation

Record exact commands, package pins, browser versions, topology, positive and negative outcomes, and any blockers. If implementation is added, run the checks listed above and document the unchanged authentication boundary. Run board/dependency and local Markdown-link checks for task and planning changes.

## Initial investigation

TASK-048/049 are complete and document the two observed ownership failures. Begin by identifying why PeerJS's live DTLS transport became unusable during the pairing attempt and whether any supported channel ownership route exists; do not infer causation solely from the responder adopting the extra channel.

## Follow-up evidence (2026-11-28)

- Corrected TASK-049's initial pairing result: the browser-control calls were serialized, causing the guest to time out before the owner started. Independently started concurrent calls passed mutual pairing and authenticated RPC (`20 + 22 = 42`) on the extra channel. However, PeerJS also emitted the InfraZero handshake frames as data events on the responder. Those frames include invitation material, so this shared-channel approach is not an exclusive provider boundary.
- Explored a different arrangement using the pinned PeerJS 1.5.5 signaling connection to exchange SDP for a second, application-owned `RTCPeerConnection`. In two local Chrome 156 tabs with the public PeerServer and `iceServers: []` on both connections, the PeerJS signaling channel remained separate; InfraZero mutual pairing and RPC (`42`) passed, and a sent unauthorized request caused no observed protected-handler dispatch. Closing the InfraZero session and creating a new connection over the same signaling path produced a fresh successful pairing. On another fresh connection, an altered remote SDP fingerprint failed with `remote-sdp-certificate-mismatch` and disconnected the guest. The test controller exchanged invitation material directly; it was not sent via PeerJS.
- [The fixture](../../tests/browser/peerjs-signaling-probe.html) is an experimental application harness, not an adapter: it has no input/message bounds, hardened failure/cleanup behavior, production provider contract, supported signaling policy, independent security review or cross-network evidence. It uses two WebRTC connections per peer pair, both of which can need NAT traversal/relay. Exact dependency pins and service/privacy context are in [the research record](../../docs/research/PEERJS-155.md). TASK-052 remains blocked until a reviewable candidate and its remaining contract/security evidence exist.
- The separate [transport contract fixture](../../tests/browser/peerjs-signaling-contract.html) passed in ego-browser Chrome `156.0.0.0`, macOS arm64, on 2026-11-28 using the public PeerServer, loopback serving and empty ICE lists. In one browser context it created two PeerJS peers and two independently owned WebRTC connections, then passed all nine existing shared transport contract checks: connection, frame limit, ordered delivery both directions, maximum/oversize frames, unsubscribe, disconnect propagation and terminal send rejection. This checks the InfraZero transport over a PeerJS-signaled connection, not a production `ConnectivityProvider` adapter.
- Added `establishSignaledWebRTC` as an optional dependency-free root API over a caller-owned `SignalingChannel`. It owns a separate WebRTC peer, supports the existing local connection budget, bounds signaling messages and timeout, rejects extra data channels, and exposes a close handle; signaling labels and SDP remain unauthenticated. [TRANSPORT.md](../../docs/architecture/TRANSPORT.md) records its limits and responder-first coordination. Unit tests cover malformed/oversized and wrong-attempt signals, cancellation, timeout, resource budget release and provider unsubscribe failure.
- The [bounded signaling browser fixture](../../tests/browser/peerjs-bounded-signaling.html) ran in two Chrome `156.0.0.0` tabs, same host and public PeerServer with `iceServers: []`: establishment and mutual pairing passed, RPC returned `42`, a forged unauthorized request received `not-authorized` with zero protected handler calls, and a fresh pairing succeeded after close/reconnect with one-slot budgets. An altered remote SDP fingerprint was rejected with `remote-sdp-certificate-mismatch`. The invitation was passed directly by the test controller. No cross-network, stable-channel or independent security claim follows.
- The [bounded API transport fixture](../../tests/browser/peerjs-bounded-contract.html) passed all nine shared transport checks in one Chrome 156 context. A packed `infrazero@0.1.0` tarball at `/private/tmp/infrazero-signal-pack/infrazero-0.1.0.tgz`, SHA-256 `8e6274aa731569f45dc3e3efb4c3488a64df95baee370201d923cedcb550c7f8`, installed offline in a clean temporary consumer; its ESM export resolved and strict TypeScript declarations compiled. This is package-consumer evidence, not a deployed release.
- Added `createPeerJSSignalingChannel`, a dependency-free structural adapter for a caller-owned open PeerJS 1.5.5 raw reliable `DataConnection`. It bounds signal frames and buffered/pending bytes, rejects a preexisting PeerJS queue, copies binary messages, detaches its own listener and never closes the caller's PeerJS objects. The helper rejects remote SDP that creates media transceivers. [TRANSPORT.md](../../docs/architecture/TRANSPORT.md) documents API ownership, coordination, signal and network limits.
- After the adapter change, `mise exec -- pnpm check` passed on 2026-11-28: 21 Vitest files / 142 tests, formatting, lint, typecheck and build. The latest clean consumer installed PeerJS 1.5.5 and the packed InfraZero tarball, resolved both ESM exports and typechecked a real PeerJS `DataConnection` against the adapter. Its tarball SHA-256 is `d41abb9706d506dfd5c8218176e4dd0fc9c6f8d8d8154e28c4622edd8d82e7d1`; the offline install first failed because the sandbox-local pnpm store lacked a transitive package, and the subsequent isolated install reused/downloaded the pinned packages with registry access.
- Using that packed artifact and PeerJS 1.5.5, local Chrome `156.0.0.0` on macOS passed the nine-case shared transport contract and two-tab mutual pairing, RPC (`42`), a forged unauthorized request returning `not-authorized` with zero protected dispatches, fresh authenticated reconnect with one-slot budgets, and a deliberately altered SDP certificate fingerprint rejected as `remote-sdp-certificate-mismatch`. Signaling used the public PeerServer and a PeerJS data connection, and both WebRTC connections used `iceServers: []`. No invitation secret was sent via PeerJS during the test. No independent security, cross-device/network, TURN, or stable-channel claim follows.

## Completion boundary

The local TASK-062 candidate is implemented and evidenced. `createPeerJSSignalingChannel` and `establishSignaledWebRTC` are optional; PeerJS remains caller-supplied and no third-party runtime dependency or mandatory service was added. The packed local tests do not approve the public PeerServer, establish stable browser support, prove cross-device/TURN connectivity, or substitute for independent security review. TASK-052 and M5 remain blocked until those separate gates are satisfied. Board and local-link checks passed: 62 unique tasks, acyclic resolving dependencies, ready prerequisites complete, and 114 Markdown files with no missing local links; `git diff --check` passed for tracked changes.
