# Transport connection contract

**Status:** implemented first-party root-library contract; network-provider interoperability remains unverified.

## Boundary

`TransportConnection` is one ordered byte path to one transport peer. It does not discover peers, select a signaling service, authenticate the peer, or define application messages. `peerId` is provider metadata and must never be treated as an authenticated InfraZero identity. Provider, discovery/signaling, identity, and runtime boundaries remain separate as described in [the system architecture](SYSTEM.md) and [ADR-003](../decisions/ADR-003-provider-boundaries.md).

The contract lives in `src/transport.ts` and is exported by `src/index.ts`. The deterministic in-process pair implements it in the same file. This is first-party InfraZero code written against handoff §10.1. PocketDB's WIP implementation was inspected as a future consumer/reference only; no PocketDB code or dependency is part of this implementation. See the [provenance inventory](../EXTRACTION.md).

## State and terminal behavior

| State | Meaning |
|---|---|
| `connecting` | Provider has created the connection attempt but cannot yet accept sends. |
| `connected` | Ordered byte sends may be accepted. |
| `disconnected` | Graceful or remote closure; terminal for this connection object. |
| `failed` | Provider failure; terminal for this connection object. |

Valid transitions are `connecting → connected`, `connecting → disconnected/failed`, and `connected → disconnected/failed`. `disconnected` and `failed` are terminal. A new connection is required for recovery. The in-process pair is constructed connected and exercises graceful disconnect; it does not simulate provider failure.

`state` gives the current state. `onStateChange` observes future transitions only and returns an idempotent unsubscribe function. A disconnected event may carry an opaque diagnostic reason; a failed event carries a `TransportError`. Reasons and peer IDs are not authentication evidence. Unsubscribing or terminal closure releases the handler reference.

## Send, receive, ownership, and limits

- `send(Uint8Array)` returns a promise. Resolve means the local provider accepted that frame into its ordered send path; it does not acknowledge remote application processing.
- Sequentially invoked sends are delivered in invocation order. Providers must not silently reorder accepted frames.
- The sender retains ownership of its input and may mutate or release it after calling `send`. A provider snapshots bytes before asynchronous use.
- Every `onMessage` callback owns its received byte array; mutation by one callback must not change another callback's view or provider storage.
- `maxMessageBytes` is the provider's effective frame bound when known. Providers omit it when no reliable bound is available and must still reject frames their own lower-level transport cannot accept.
- An oversize or non-connected send rejects with `TransportError` and a stable code (`message-too-large` or `not-connected`). A provider with a bounded outstanding-send queue can reject saturation with `backpressure`. Provider failures use the `failed` state and `transport-failed` error code where applicable.
- Message and state callbacks are synchronous notifications, not RPC handlers. Consumers must catch their own application errors and release subscriptions when their scope ends.

The in-process factory defaults to 65,536 bytes, validates a positive safe-integer override, snapshots input bytes, delivers to current handlers in registration order, and gives each handler an independent copy. Its fixed synthetic peer IDs are test labels only and are not unique across pairs.

## Connection establishment and recovery

`establishSignaledWebRTC(options)` is a TASK-062 boundary for one application-owned WebRTC connection over a caller-supplied `SignalingChannel`. The caller starts the responder first, supplies the same 16–128 character ASCII attempt ID to both sides, selects ICE policy and retains ownership of signaling. The helper uses one non-trickle offer/answer exchange, bounds each UTF-8 signaling message to 64 KiB, filters routing labels and attempt IDs, applies a 30-second default deadline (100 ms–120 seconds), and closes its peer connection on failure, abort or returned-handle close. Optional runtime-local connection budgets and per-connection frame limits remain available. Extra incoming data channels are closed. The returned transport is unauthenticated until the existing pairing protocol succeeds; signaling labels and SDP are untrusted and the attempt ID is routing only. Exchange invitation secrets through an application-selected secure path, not logs or URLs.

Local evaluation used a separate PeerJS data connection for signaling and a second InfraZero-owned peer connection. This creates two network paths and may require NAT traversal or relaying for each. It is not a mandatory PeerJS integration or a supported configuration: the public PeerServer's operational/privacy characteristics, external-network behavior, error cases, and independent security review remain open. TASK-062 records local and clean-consumer validation; provider approval and cross-network evidence remain open.

`createPeerJSSignalingChannel(connection)` adapts a caller-supplied, already-open PeerJS 1.5.5 raw, reliable data connection without importing PeerJS. It subscribes only to that connection's data events, rejects signals larger than 64 KiB, applies a 1 MiB buffered/pending bound and rejects an existing PeerJS send queue. It accepts binary data only and copies messages for subscribers. Closing the adapter removes its listener; the caller owns and closes the PeerJS connection and Peer instance. The optional InfraZero connection budget covers the separate owned InfraZero data channel, not the PeerJS signaling connection or browser-native buffers. PeerJS signaling metadata and peer IDs do not authenticate users. PeerJS is optional and the application chooses its PeerServer and ICE/TURN policy.

For example, once an application has opened a reliable PeerJS `DataConnection` with `serialization: 'raw'`, each endpoint may pass it to the adapter. The application coordinates the same fresh attempt ID and starts the responder first:

```ts
const signaling = createPeerJSSignalingChannel(peerJsConnection);
const link = await establishSignaledWebRTC({
  signaling,
  peerId: peerJsConnection.peer,
  attemptId,
  role, // "initiator" or "responder"
  ice: { iceServers: applicationIceServers },
  resourceBudget,
});
// Perform invitation pairing on link.connection before authenticated RPC.
// On teardown: close the session, link, signaling adapter, and PeerJS objects.
```

The adapter reports local send acceptance only. A rejected send can still have been queued by PeerJS, so the remote outcome is unknown; use a fresh attempt ID for a new attempt and do not automatically retry application operations. A caller must arrange a signaling connection, coordinate the attempt ID and distribute invitations securely. Each endpoint's establishment promise reports only its own local channel state: the application must coordinate that both endpoints have installed their pairing receivers before either sends pairing messages. The transport does not buffer messages for listeners that have not yet subscribed. The 64 KiB bound applies to encoded SDP including its envelope; large descriptions fail. Establishment uses non-trickle ICE and has no automatic retry. The local probe used an empty ICE list for both WebRTC paths; real networks may require explicitly configured STUN/TURN for each. The application owns the availability, privacy, costs, lifecycle and credentials of those services.

`createConnectionLifecycle(establish, options)` wraps a caller-provided transport and authentication establishment function. The callback must resolve only after the transport is connected and any required authentication has completed. The lifecycle owns deadlines, retry delays, state notifications, the current connection subscription and close cleanup; peer discovery, signaling, ICE configuration and application resynchronization remain caller-owned.

Lifecycle states are `connecting`, `connected`, `closing`, `closed` and `failed`. A new lifecycle starts in `connecting`; read `.state` for its current value and subscribe with `onStateChange` for future transitions. The first successful connection resolves `.ready`. A disconnected or failed active transport moves the lifecycle to `failed`; it does not reconnect or replay calls automatically. The caller may explicitly call `reconnect()` after failure, which runs the same bounded transport/authentication establishment procedure. `close()` is idempotent and terminal.

Defaults are a 10,000 ms deadline per establishment attempt, three attempts, and a 250 ms exponential retry base capped at 2,000 ms. Hard ceilings are 120,000 ms per attempt, five attempts and a 10,000 ms delay cap. Retry delay is deterministic (no jitter) so consumers can reason about the maximum schedule. An optional `AbortSignal` cancels the initial cycle. `close()` aborts any active attempt. If a provider ignores abort and later resolves with a connection, that late connection is immediately disconnected. Invalid overrides throw `RangeError` before attempts begin.

Retries apply only to the callback that establishes and authenticates a connection. Do not put application mutations in that callback or resubmit them after a disconnect. A transport's local send acceptance is not remote delivery; after a connection is lost, a mutation outcome may be unknown. Consumers own operation recovery and state resynchronization. This helper does not promise availability, transparent failover or service continuity.

## Provenance and validation boundary

`src/transport.ts` was first introduced by TASK-001 in InfraZero and refined by TASK-006. Its implementation source is this repository; no donor file was copied or adapted. PocketDB source paths and tests are recorded as future comparison references in `docs/EXTRACTION.md`. TASK-030 is the later P2 baseline for TASK-017 and does not block this contract.

The shared contract runner in `tests/transport-contract.js` passes against the in-process transport and in the real-browser local-pair harness. The [Hello Peer example](../../examples/hello-peer/README.md) also passed a two-context local Chrome Canary 159.0.0.0 text/binary exchange using manually copied SDP and `iceServers: []`; this is same-host evidence only. The first-party WebRTC adapter is implemented in `src/webrtc.ts`; it wraps a caller-negotiated, reliable ordered `RTCDataChannel` and does not own peer creation, signaling, ICE configuration, identity or discovery. It defaults to a 65,536-byte frame limit when the caller cannot provide a negotiated limit, caps `bufferedAmount`, serializes sends in invocation order and bounds outstanding payload bytes. It sets the channel's `binaryType` to `arraybuffer` while attached and restores the previous value at terminal teardown. Unordered and partially reliable channels are rejected.

The adapter's unit tests use a deterministic fake channel. `tests/browser/webrtc.html` separately establishes two local browser peers with ICE servers disabled and runs the shared contract; its SDP exchange remains within one page and is not evidence of signaling integration, Internet reachability or cross-network support. No PocketDB code was copied or adapted for this provider.

The bare channel adapter alone does not prove which `RTCPeerConnection` owns it and does not authenticate its peer. The [Chrome 159 local binding probe](../research/REFERENCES.md#browser-webrtc-channel-binding-probe-2026-11-28) found the peer connection's SCTP/DTLS transport and remote certificate chain. TASK-012 adds a peer-connection-owned facade and its local pairing harness also passes in Safari 27.0.1. [ADR-007](../decisions/ADR-007-browser-webrtc-authentication-binding.md) remains proposed pending broader release security gates. The current generic transport must not be used as proof of authenticated identity.
