# Runtime-local resource budgets

**Status:** TASK-046 implementation and scoped validation complete. The optional shared context, connection/RPC/transfer enforcement and defaults are implemented in this checkout. Unit, integration, and local browser harnesses pass; workload tuning and broader release evidence remain open. Defaults are not workload-validated.  
**Finding:** SR-04 / SEC-06.  
**Decision boundary:** application-created, in-memory context shared across InfraZero connections in one runtime instance. Each tab, worker, process or device has a separate context; this is not a distributed quota or service-wide rate limit.

## API and ownership

The root library exports `createResourceBudgetContext(options?)`. The returned context owns only bounded counters, identity buckets and cleanup leases; it starts no timers, services, network activity or diagnostics. Callers pass the context to direct WebRTC connection creation and authenticated RPC/transfer facades. Omitting it preserves current per-peer safeguards and does not create a global singleton. Core protocol, authentication, message-size, authorization and fail-closed checks remain mandatory regardless of budget configuration.

Applications using the optional shared limits pass the same context to `createWebRTCPeer`, pairing (`authenticateInvitationOwner` or `acceptPairingInvitation`), `createRpcPeer`, and `createBinaryTransferPeer`; the transfer facade also requires the matching authenticated session. The context is scoped to one application runtime and should be closed with that runtime.

An InfraZero transport connection reserves aggregate and unauthenticated capacity as soon as the WebRTC facade wraps the data channel. It remains counted against the unauthenticated cap until mutual pairing verifies the remote identity. Pairing then associates the lease with the authenticated identity fingerprint. The current architecture receives an already-created `RTCPeerConnection` from the application, so this budget cannot count peer-connection creation, SDP exchange or ICE work before the data channel reaches InfraZero; those remain provider/application responsibilities. Provider `peerId`, room ID and signaling metadata must never be used as the identity key. Failure, timeout, disconnect, session close and context close release the connection lease. The context caps tracked identity entries and evicts only buckets with no active connection or operation after the configured 10-minute inactivity window; if the identity table is full, a new identity fails closed with `resource-exhausted` rather than growing state without bound.

RPC and transfer facades reserve shared units from the same context in addition to their existing per-peer checks. Reservations are acquired before retaining active/pending request state or payload buffers, and released in `finally` paths, including rejection, abort, timeout and connection close. Because JavaScript cannot account for browser-native buffers, garbage-collection timing or application allocations, aggregate byte counters describe InfraZero-owned snapshots and protocol buffers only; they are bounded accounting, not a claim to cap total process memory.

## Implemented defaults and hard ceilings

The defaults and ceilings below are implemented in `src/resource-budget.ts`. Unit/integration/browser coverage exercises selected bounds and cleanup paths. Applications may select lower limits or raise them only up to the hard ceiling. Workload-based tuning and resource-stress validation remain open under TASK-046/M5.

| Dimension | Implemented default | Hard ceiling | Enforcement point and notes |
|---|---:|---:|---|
| Active connections in one context | 32 | 256 | Reserve when the WebRTC facade wraps a data-channel transport; includes unauthenticated attempts. |
| Concurrent unauthenticated connections | 8 | 32 | Aggregate provisional slots only; do not allocate attacker-keyed map entries. |
| Active connections per authenticated identity | 4 | 32 | Attach after successful pairing; per-identity slots are shared across connections. |
| Active inbound RPC handlers, aggregate | 128 | 1,024 | Reserve after request validation and immediately before dispatch; keep authorization as the dispatch gate. |
| Active inbound RPC handlers, per identity | 32 | 256 | Do not queue beyond existing per-peer behavior; recheck authorization immediately before handler invocation. |
| Pending outbound RPC calls, aggregate | 128 | 1,024 | Reserve before retaining pending state; release on response, failure, abort, timeout or disconnect. |
| Pending outbound RPC calls, per identity | 32 | 256 | Retain existing per-peer pending limit as defense in depth. |
| Active and pending RPC request-frame bytes, aggregate | 16 MiB | 256 MiB | Counts encoded pending outbound requests and active inbound request frames; protocol frame size remains capped at 64 KiB. Responses and application-expanded values remain bounded per frame/concurrency but are not included in this byte counter. |
| RPC frame bytes | 64 KiB | 64 KiB | Existing protocol hard maximum; shared context cannot raise it. Provider transport may impose a lower limit. |
| One transfer payload | 16 MiB | 64 MiB | Preserve the current transfer hard maximum; account send and receive independently. |
| Concurrent transfers, aggregate | 16 | 256 | Reservation spans one transfer lifecycle and is released on success/failure/cancel/disconnect. |
| Concurrent transfers, per identity | 4 | 32 | Existing per-peer maximum remains independently enforced. |
| Buffered transfer bytes, aggregate, each direction | 64 MiB | 256 MiB | Counts InfraZero-owned send snapshots and receive buffers; does not estimate browser or application copies. |
| Request rate per authenticated identity | 120 requests/minute, burst 30 | 600 requests/minute, burst 120 | Token bucket keyed by verified identity; bounded by the context identity-table limit. Reject with `resource-exhausted`; do not delay or queue. |
| Identity tracking entries | 256 | 1,024 | Fixed-size bounded table; retain active identities, evict idle buckets after 10 minutes without an operation. |

Message/frame bounds remain per-message protocol invariants; aggregate RPC-frame and transfer counters cover their separately tracked buffers across connections. Do not represent these owned-byte counters as hard process-memory limits: parsed values, temporary copies, browser-native buffers and application allocations can consume more memory.

## Required enforcement mapping

- **Connections:** count each wrapped InfraZero data-channel transport in aggregate; after pairing attach the lease to the verified identity. SDP, ICE and peer-connection work that happens before the library receives a channel cannot be counted by the current caller-owned WebRTC facade.
- **Concurrent and pending RPC:** keep the existing per-peer checks and reserve/release additional context units. Unauthorized requests consume no handler slot and never reach the handler.
- **Message size:** preserve protocol and transport frame limits at each boundary. Configuration cannot increase the RPC hard maximum; transports may choose smaller limits.
- **Transfer size and concurrency:** preserve per-transfer byte ceiling, per-peer concurrency and buffering; add context-wide transfer/byte reservations before buffer retention.
- **Per-identity request rate:** enforce only after authenticated session establishment, before RPC dispatch; use fixed bounded token-bucket state. Pairing/unauthenticated traffic remains protected by connection, message and handshake timeout limits, not a spoofable identity rate key.
- **Aggregate runtime consumption:** count active leases, RPC units, transfer units and InfraZero-owned RPC/transfer frame buffers in this context. Native WebRTC memory, parsed-value expansion, application handler allocations and activity in other contexts are outside this counter.

## Failure, cleanup and validation contract

Exhaustion fails closed with a fixed `resource-exhausted` code and no attacker-supplied identity, payload or secret in the error. No work is queued by the budget context. Connection and operation leases are idempotently releasable. Context close rejects new reservations and releases tracked connections; active RPC handlers still receive cooperative cancellation and may have side effects already in progress.

TASK-046 regression coverage includes aggregate and unauthenticated connection exhaustion/release, per-identity connection limits, shared RPC active/pending/byte/rate bounds, transfer byte/concurrency accounting and context isolation; RPC release after success, handler failure and cooperative cancellation; transfer accounting cleanup under success, cancellation, rejection, timeout, disconnect and close with a stubbed pairing guard; and WebRTC connection failure and close cleanup. A 1,000-cycle in-process connection test and a 12-cycle local authenticated browser test exercise capacity reuse; the latter rotates three guest identities and uses one-slot contexts. These bounded tests do not establish workload sizing or stable browser support. Workload-based tuning remains open.

No Redis, hosted rate limiter, logging service, central signaling service or module-global singleton is part of this design. Applications that require quotas across tabs, devices or server instances must enforce them in their own coordination layer.
