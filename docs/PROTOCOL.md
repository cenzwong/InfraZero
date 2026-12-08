# Generic protocol v1

The root library implements a draft generic envelope in `src/protocol.ts`. The protocol fixture in `tests/fixtures/protocol-v1.ts` pins its current JSON wire representation. Version 1 is not a released or accepted external protocol; changes remain possible until ADR-004 and the release gates are approved.

## Message model

Every message has `version: 1`, a bounded caller-supplied `id`, and exactly the fields defined for its message type. Version and correlation errors are explicit; unsupported extra fields are rejected.

| Type | Additional fields | Use |
|---|---|---|
| `hello` | `supportedVersions: number[]` | Offer 1–8 distinct positive protocol versions |
| `hello-ack` | `selectedVersion: number` | Select one version; the session layer must confirm it was offered |
| `authenticate` | `phase: "challenge" \| "proof"`, `payload` | Carry the draft TASK-012 invitation and mutual-authentication exchange described below |
| `request` | `method`, `payload` | Invoke an application-registered method |
| `response` | `payload` | Return a successful correlated result |
| `error` | `error` | Return `code`, `message`, `retryable`, and `outcome` (`not-started`, `unknown`, or `completed`) |
| `event` | `name`, `payload` | Carry an application-owned event |
| `heartbeat` | — | Carry a liveness message |
| `cancel` | `requestId` | Request cancellation of a correlated operation |

The authenticated event facade performs per-connection capability checks, bounded duplicate-ID suppression and best-effort direct or broadcast delivery. Local transport acceptance is not remote handler execution or persistence. See [the event contract](architecture/EVENTS.md).

`id` is the envelope/correlation identifier. A `response` or `error` uses the associated request ID; an event, heartbeat, authentication message or cancellation message uses a fresh ID. A cancellation names its target in `requestId`. `disconnect` is represented by transport lifecycle, not a protocol frame. The RPC layer handles duplicate request IDs, cancellation and authorization; the codec itself does not grant authorization or dispatch handlers.

## Draft browser invitation and pairing v1

This is an InfraZero draft wire contract implemented by TASK-012 and still subject to ADR-004 and browser release gates. It is browser-only and supported only over the peer-connection-owned, data-channel-only direct WebRTC facade; a generic `TransportConnection` or `peerId` cannot provide the binding capability. The pairing API returns an authorization session only after both sides complete the exchange. The generic raw transport remains unauthenticated; TASK-013's RPC facade gates method handlers on the returned session.

The invitation token is unpadded base64url of an encoded `authenticate` envelope. Its exact payload keys are `kind: "invitation"`, `purpose: "infrazero.invitation.v1"`, `claims`, and `signature`. Claims contain `invitationId`, `issuerFingerprint`, `issuerPublicKey` (SPKI bytes), optional `expectedPeerFingerprint`, sorted unique `capabilities`, `issuedAt`, `expiresAt`, and a random 32-byte bearer `secret`. The inviter signs canonical `encodeEnvelope` bytes for an `event` named `infrazero.invitation.v1` using ECDSA P-256/SHA-256 with the `invitation.v1` domain label. Issuer revocation/use state is in memory; the inviter handle is single-use and revocation disconnects its active session. IndexedDB identity storage does not make origin code trustworthy.

The mutual exchange has five messages, all on the same bound data channel and with no application requests/events enabled during pairing:

1. The invitee sends an `authenticate/challenge` payload with exactly `kind: "guest-hello"`, the invitation token, guest identity SPKI/fingerprint, a fresh 32-byte guest nonce, and the guest local/remote DTLS certificate fingerprints read from its owning peer connection.
2. The inviter verifies the token signature and in-memory issuance state, checks expiry/revocation/expected identity, and cross-checks the guest's local/remote fingerprints against its own remote/local fingerprints. It sends an `authenticate/challenge` payload with exactly `kind: "owner-challenge"`, the canonical transcript, inviter SPKI and inviter signature over that transcript. Transcript fields are invitation ID, protocol version 1, both stable identity fingerprints, the four peer-relative DTLS fingerprints, both fresh 32-byte nonces, sorted invitation capabilities, and issue/expiry times.
3. The invitee verifies the inviter key/signature, reciprocal live-channel fingerprints, invitation identity/scope/time and transcript fields. It sends an `authenticate/proof` payload with exactly `kind: "guest-proof"`, its transcript signature and HMAC-SHA-256 capability proof over the transcript using the bearer secret.
4. The inviter verifies both proofs and current invitation state, then sends an `authenticate/proof` payload with exactly `kind: "owner-proof"`, an inviter signature over the transcript and guest signature.
5. The invitee verifies the inviter proof and sends an `authenticate/proof` payload with exactly `kind: "guest-ack"`, a guest signature over the inviter-proof input. Only after this acknowledgement does the inviter return its session; the invitee returns after sending it.

Every phase rejects unknown/missing fields, invalid ordering, malformed bytes, mismatched identities/certificates, invalid signatures/MAC, expiry, replay, revocation or disconnect. Failures close the channel and expose a generic public error without token/key/signature content. The pairing layer does not persist invitation issuance/revocation state across reloads or enable authenticated pairing on other adapters. Authenticated method dispatch is provided separately by the RPC layer below.

Generic fields contain no database or engine identifiers. Applications may define such names inside their own `method`, `name`, or payload values. PocketDB's protocol and later migration compatibility remain downstream application concerns.

## Values and limits

- Payload values are `null`, booleans, finite numbers, strings, `Uint8Array`, arrays, and plain string-keyed records.
- `undefined`, `BigInt`, functions, symbols, class instances, accessors, cyclic values, sparse arrays and extra array properties are rejected.
- Object entries are sorted by UTF-16 code-unit key order in the wire form. User objects are tagged so a payload cannot be confused with the codec's binary/array/object tags.
- Binary payloads use unpadded base64url in the JSON wire representation. The decoder rejects malformed and non-canonical base64url.
- Maximum encoded message size defaults to 65,536 bytes and may be lowered by the caller. The current transport default is the same; the codec does not raise the transport's limit.
- Maximum logical payload depth: 32. Maximum logical value count: 4,096. Maximum array items: 1,024. Maximum object properties: 256. Maximum string value: 16,384 UTF-8 bytes. Envelope identifiers, method/event names, error codes and object keys are at most 128 characters. Error text is at most 512 characters.
- JSON parsing rejects raw wire nesting above 128 levels before parsing. UTF-8 decoding is fatal; malformed UTF-8 does not substitute replacement characters.
- The codec checks structure and bounds only. Authentication, capability scope, authorization, rate limits, active RPC concurrency, and safe handler execution are separate requirements in [the security model](SECURITY.md).

These are the current v1 implementation bounds, not performance claims. They can be changed only with fixture updates, tests and a reviewed protocol decision before release.

### Binary transfer frames

Bounded binary transfer is implemented outside the draft RPC/control envelope in `src/transfer.ts`. Its dedicated ordered-byte framing, per-transfer and aggregate memory limits, receive deadline, cancellation and SHA-256 rules are described in [the transfer contract](architecture/TRANSFER.md). It is not a released protocol extension or an authentication layer; applications must authorize the peer and treat the sender's receipt as local frame acceptance only.

## Error handling

Local codec failures throw `ProtocolCodecError` with one of `invalid-envelope`, `invalid-value`, `invalid-utf8`, `message-too-large`, or `unsupported-version`. Remote RPC errors use the versioned structured `error` field. The SDK must avoid returning keys, capabilities, signatures or raw private parser details in public errors.

### Authenticated RPC limits and outcomes

`createRpcPeer(connection, session, options)` attaches one RPC dispatcher to one live authenticated connection. A registered method has one fixed required capability. The receiver's successful current-session/capability check after budget accounting and immediately before invoking the handler is the authorization linearization point; the caller's capability option is only a local preflight and never grants remote authorization. The current dispatcher does not queue work. If a later design adds a queue, authorization must be revalidated immediately before dispatch. Duplicate active request IDs fail the connection; duplicate IDs retained in the bounded completed-ID set receive `duplicate-id` without dispatch. Unknown methods, denied capabilities, request-size violations and exhausted active capacity receive structured errors before dispatch.

Defaults are 32 active inbound handlers, 32 pending outbound calls, 256 retained completed inbound IDs, a 15,000 ms call timeout, and request/response byte limits equal to the lower of the transport maximum and 65,536 bytes. Callers may lower or raise count/timeout settings up to these hard ceilings: 256 active handlers, 256 pending calls, 4,096 retained IDs and 120,000 ms maximum timeout. Message-size limits cannot exceed the transport limit or the 65,536-byte hard maximum. `maxTimeoutMs` and `defaultTimeoutMs` have a 100 ms minimum. Invalid limit overrides throw during construction.

Caller abort and timeout send a `cancel` frame when the transport remains usable, reject locally, and clear the pending timer/listener/map entry. The receiving handler gets an `AbortSignal`. Closing the facade, disconnecting the transport and remote handler failure also clean their owned pending/active state; applications must still make their handlers respond to cancellation if prompt resource release matters. Already-dispatched handlers may have performed irreversible side effects: InfraZero does not roll them back, and the application owns transactions, idempotency and compensation. The RPC layer never retries. Local rejection after sending reports `outcome: "unknown"` because the handler may have started; pre-dispatch rejection reports `not-started`; a correlated remote result or error reports `completed`. An error envelope's stable `code`, `retryable` and `outcome` remain available on `RpcError.remoteCode`, `.retryable` and `.outcome`. Local handler exceptions return a generic `handler-failed` message without exception details.

These per-peer ceilings are supplemented by an optional caller-shared `createResourceBudgetContext()` for runtime-local aggregate connections, active/pending RPC, request bytes, authenticated-identity request rate, transfer count and transfer bytes. Its finite defaults, configurable hard ceilings, setup/accounting boundaries and local-only ownership are documented in [RESOURCE-BUDGETS.md](RESOURCE-BUDGETS.md). The context is opt-in and scoped to one JavaScript runtime; it does not provide distributed quotas or account for caller-owned peer-connection setup, SDP/ICE before a channel exists, browser-native buffers, or application allocations. Defaults are not yet workload-validated. The layer still has no method schema, replay-resistant mutation key, or automatic idempotency policy. For a timed-out or disconnected mutation, do not automatically retry when execution may have occurred.

## Downstream PocketDB migration

PocketDB is a work in progress and is expected to refactor to consume InfraZero after InfraZero's browser library and release gates are established. PocketDB compatibility, migration and donor-baseline tasks do not gate InfraZero's browser MVP. When that downstream refactor is scheduled, its application protocol and compatibility choices belong to PocketDB; InfraZero must not absorb database or engine identifiers into its generic protocol.

## Golden vector

The stable fixture currently asserts this deterministic request encoding:

```json
{"version":1,"type":"request","id":"r1","method":"profile.get","payload":{"$iz":"object","entries":[["active",true],["blob",{"$iz":"bytes","data":"AQID"}],["name","Ada"]]}}
```

This is a source/test fixture, not a release interoperability promise. Add negative vectors for unsupported versions, unknown fields, invalid data tags, excess sizes/depth and invalid UTF-8 whenever the codec contract changes.
