# Browser MVP security model

**Status:** browser pairing, bounded RPC, lifecycle, events, binary transfer and optional runtime-local resource budgets are implemented. The latest `mise exec -- pnpm check` passed 19 files / 127 tests. Local Chrome 156 browser checks covered authenticated RPC, a 262,181-byte dedicated budgeted transfer and 12 authenticated connect/disconnect cycles across three guest identities. The earlier transfer timeout was reproduced when RPC and transfer shared a connection; the transfer protocol requires its own connection. Earlier Safari 27.0.1 and Chrome Canary 160 runs are recorded in [the browser matrix](BROWSER-MATRIX.md). These results do not prove workload sizing, cross-device connectivity or independent security approval. Chrome Stable 158.0.8127.89 passed the local workspace lifecycle harness. The packed stable-browser and M5 release gates remain open. See [ADR-004](decisions/ADR-004-protocol-and-security.md), [ADR-007](decisions/ADR-007-browser-webrtc-authentication-binding.md), [the extraction audit](EXTRACTION.md), and [the security review](SECURITY-REVIEW.md).

## Security responsibility boundaries

| Layer | Mandatory ownership | Configurable or application-owned boundary |
|---|---|---|
| **InfraZero Core** | Peer identity, authentication, pairing, live-channel binding, protocol validation, method capability authorization, session lifecycle and fail-closed dispatch. Configuration cannot disable these invariants. | Core supplies transport-neutral contracts and finite local per-peer safety limits. It does not operate discovery, signaling, STUN/TURN, a relay, or a logging service. |
| **Configurable policies** | No policy may bypass core identity, authorization, protocol or size checks. | Applications may select discovery/signaling providers, ICE servers, resource-budget contexts, timeouts and cooperative cancellation behavior. Limits may tighten or rise only within documented hard ceilings. |
| **Application responsibility** | Core reports bounded outcomes and cancellation signals; it does not claim to undo work. | Applications own business authorization, data governance, transaction boundaries, idempotency, handler cancellation, rollback/compensation and their own logs/telemetry. |

The successful session/capability check immediately before invoking a registered handler is the RPC authorization linearization point. Requests arriving later are checked against current session state and cannot dispatch after revocation or expiry. A handler already invoked may have irreversible effects. Caller cancellation, timeout, connection close and remote cancellation use standard `AbortSignal` cooperatively; cancellation does not guarantee application work stopped or was rolled back, and the library never retries an uncertain mutation. See TASK-044 and [ADR-004](decisions/ADR-004-protocol-and-security.md).

## Runtime-local resource budgets

Applications may create and share `createResourceBudgetContext()` across connections, pairing, RPC and binary transfer to apply finite aggregate and verified-identity limits within one JavaScript runtime. See [RESOURCE-BUDGETS.md](RESOURCE-BUDGETS.md) for implemented defaults, hard ceilings and accounting boundaries. Each tab/worker/process has its own context; InfraZero does not provide a distributed quota. The context cannot count caller-owned peer-connection creation, SDP/ICE work before a channel reaches InfraZero, browser-native buffers, or application allocations. Defaults are not yet workload-validated; independent review and M5 release evidence remain open.

## Sensitive-data handling contract

InfraZero does not add a logging or telemetry subsystem. The library must not put sensitive inputs in generated URLs, fixed diagnostic fields, or library-generated errors. Pairing errors expose a fixed message with bounded code/stage values; RPC handler exceptions are returned as a generic `Remote handler failed` error; transfer errors use fixed messages and do not include transfer bytes.

| Data | InfraZero handling | Application responsibility |
|---|---|---|
| Pairing invitations | Treat invitation strings as bearer secrets. Do not interpolate them into URLs, error text, diagnostics, or library-owned logs. | Share only with the intended peer; keep them out of query parameters, static assets, analytics and application logs. |
| Bearer tokens | Treat bearer credentials as secret values; generic protocol errors must not echo them. | Scope, expire, transmit and store them according to the application threat model; never place them in URLs or logs. |
| Private keys | Keep private key material out of public errors and diagnostics; generated key objects are non-extractable. | Protect any application-managed persistence and never export or log private key material. |
| Session credentials | Keep authenticated session state in runtime objects; do not serialize it into diagnostic output. | Apply application-specific session storage and expiration policy without treating a peer ID as a credential. |
| RPC payloads | Validate and bound payloads; do not include payload values in protocol errors or automatic diagnostics. | Redact payloads before any application-owned logging or telemetry. |
| Transfer contents | Transfer errors and observer callbacks expose bounded error codes/messages, not rejected frame contents. | Treat received bytes as sensitive application data; decide storage, retention and logging explicitly. |

Safe application diagnostic: record an allowlisted error code and operation stage, such as `pairing-failed / verify-invitation`. Unsafe patterns include `?invite=${token}`, logging the complete RPC payload, or converting transfer bytes to a string for an error message. These examples describe application behavior; InfraZero cannot control arbitrary same-origin code or its logs. Any future diagnostics API must redact by default and include regression tests proving the redaction boundary.

## Assets

- Persistent peer private keys and their public-key identities.
- Invitation capability secrets, expected peer identity, scope and expiry.
- Connection-specific authenticated identity and service authorization.
- Registered RPC handlers and the local resources they can access.
- User-controlled structured and binary payloads, including data already buffered for transfer.
- Partial transfer state, queued outgoing snapshots and completed-transfer IDs retained for bounded replay detection.
- Public signaling metadata and the availability/privacy of discovery and signaling services.

Application code and static assets are public. They must not contain a shared capability, production credential or private key. A public peer ID, display name, room ID, browser tab ID or signaling record is an identifier, not proof of identity or authorization.

## Trust boundaries and attacker capabilities

| Boundary / actor | Treat as untrusted because | Relevant capability |
|---|---|---|
| Unauthenticated remote peer | Anyone who can discover or address a peer may attempt to connect | Send malformed, oversized, replayed or high-rate traffic; claim another peer's metadata; trigger resource use before authorization |
| Authenticated but malicious peer | Authentication proves control of a key/session, not good behavior | Invoke any exposed operation repeatedly, send hostile values, disconnect mid-operation, and probe error behavior |
| Discovery/signaling service or relay | It helps peers find/connect but is not an InfraZero authority | Observe connection metadata, delay/drop/replay signaling, misdirect offers, or deny service; it must not grant application permissions |
| Browser storage and same-origin application | Browser persistence can be cleared; same-origin script runs with application authority | Lose a persisted identity after eviction, or expose keys/capabilities if the application origin is compromised |
| Application-registered handler | It executes application code with that app's privileges | Cause application-specific side effects; the SDK cannot make an unsafe handler safe |

The model assumes the browser and application origin are not already compromised. If an attacker controls the running origin, they can exercise the application's authority and access data available to its scripts. Browser suspension, user-mediated device compromise, traffic analysis and service availability are not solved by peer authentication.

## Required request sequence

1. Establish a provider connection. The provider's peer ID or metadata is only a routing hint.
2. Read a channel-binding value from the actual live connection. For WebRTC, wait for the peer-connection-owned SCTP DTLS transport to connect, hash its remote certificate chain, require the remote SDP SHA-256 fingerprint to match a certificate in that chain, and take the local SHA-256 fingerprint from current local SDP. Fail closed on missing/ambiguous fingerprints, certificates or mismatch. Optional transport stats are not an authentication prerequisite.
3. Exchange a fresh, expiring challenge and prove the expected persistent identity, connection binding and invitation capability. The transcript must include the canonical protocol/session fields required by the approved protocol design.
4. Validate invitation scope, expiry, replay state, revocation and resource limits. Establish an authorization session tied to this exact connection.
5. Decode and validate a bounded versioned envelope. The RPC facade checks method registration, request limits and current authorization immediately before dispatch; that successful check is the authorization linearization point. The generic transport alone is unauthenticated.
6. Execute only an explicitly registered handler. Pass a cooperative `AbortSignal`; on disconnect, expiry or revocation reject subsequent protected work and clean up owned pending state. Do not imply rollback or silently retry a mutation whose result is unknown.

No unauthenticated, incorrectly bound, expired, revoked, malformed or unauthorized request may reach a registered handler. TASK-012 returns no authenticated session before mutual proofs; TASK-013's RPC facade enforces session authorization at application handler dispatch. A transport's encryption or a relay's peer match does not establish InfraZero identity or service authorization.

## Security invariants and planned regression map

The IDs below are stable regression identifiers. TASK-012 has unit/browser coverage; the TASK-013 browser cases listed in its task record ran over independently paired WebRTC connections in Chrome Canary 159. TASK-043 reproduced the earlier packed Safari failure, traced it to an optional transport-stats certificate ID being treated as required, and fixed it with live-certificate/active-SDP fingerprint validation. The updated packed consumer passed local pairing, RPC and event delivery in Chrome Canary 160 and Safari 27.0.1 on one host. This proves only those local paths, not stable-channel ranges or cross-network operation. Browser integration tests exercise real provider connections and independent connections for channel-binding properties.

| Invariant | Required planned regression cases | Evidence/source pattern and current limitation |
|---|---|---|
| **SEC-01 Identity and channel binding:** an authenticated session is bound to the actual live connection, not a public ID or metadata | TASK-043 regressions cover absent/ambiguous local SDP fingerprints, live remote certificate mismatch, missing/closed DTLS, absent certificates, generic transport rejection and peer-connection ownership through the public facade. TASK-013 rejects expired, revoked and disconnected sessions at RPC construction; rejected-session handler non-dispatch is covered by the browser harness. | The final packed local consumer passed authentication, RPC and event delivery in Chrome Canary 160 and Safari 27.0.1. The earlier detailed stats probe is Chrome-only and optional stats are not required by the binding implementation. Trystero/PeerJS remain unsupported for authenticated operations pending their own binding evidence. |
| **SEC-02 Challenge freshness:** challenge nonces are unpredictable, single-use and expire | TASK-012 creates independent 32-byte random nonces, binds both to the invitation-scoped transcript, enforces message ordering and applies a bounded read timeout. The browser matrix covers out-of-order proof and replayed invitation; a dedicated duplicate-nonce vector remains planned. | Pairing lifetime is bounded by invitation expiry and per-message timeout; no standalone nonce-reuse test is recorded. |
| **SEC-03 Invitation scope and capability:** only the expected identity may exercise granted service/operation scope | TASK-012 unit/browser regressions cover signed invitation verification, tampering, expected-peer checks, granted capability, out-of-scope authorization, HMAC proof and invitation expiry. TASK-013 rechecks the registered capability immediately before handler dispatch; browser evidence proves denied caller and unregistered method paths do not dispatch. | Scope is an opaque sorted capability list owned by the application. Database, route and engine identifiers are not InfraZero protocol concepts. |
| **SEC-04 Revocation and expiry at point of use:** every protected operation checks current session state before dispatch | TASK-012 sessions dynamically report authorized, expired, revoked or disconnected. TASK-013 checks current authorization immediately before dispatch. TASK-044 adds deterministic evidence that authorization changes prevent later dispatch while already-dispatched work is not rolled back. | Revocation/disconnect can cooperatively abort in-flight handlers; expiry/revocation cannot generically reverse application side effects. Issuer revocation state is process-local. |
| **SEC-05 Parse-before-dispatch:** malformed, unsupported-version, oversized and over-deep input cannot reach a handler | The generic InfraZero codec enforces version, byte-size, depth, collection, property, string and field limits with unit regressions. TASK-013's browser harness verifies malformed frames and malformed/oversized requests do not invoke handlers, and expired/revoked/disconnected sessions cannot create RPC peers. | Codec bounds are implemented in `src/protocol.ts`; malformed frames fail the connection and do not dispatch. |
| **SEC-06 Explicit methods and bounded resources:** RPC can call only registered names and cannot exceed message, concurrency, identity-rate or runtime-instance budgets | Existing tests cover unregistered methods, duplicate IDs, per-peer active/pending limits and bounded frames/transfers. TASK-046 implements shared per-identity and aggregate local budgets documented in [RESOURCE-BUDGETS.md](RESOURCE-BUDGETS.md). | Existing per-peer guards remain in force; shared budgets are optional and scoped to one runtime. No distributed quota is implied. |
| **SEC-07 Cancellation, disconnect and mutation outcome:** cancellation cleans owned resources and never silently repeats uncertain work | TASK-013 covers caller abort, timeout, transport disconnect, handler signal, facade close and generic handler errors. TASK-044 adds deterministic authorization-change/async-handler outcome coverage. | `AbortSignal` is cooperative. Applications own cancellation response, transactions, idempotency and compensation; the library cannot guarantee rollback. |
| **SEC-08 Sensitive-data handling:** library-generated URLs, messages, errors and diagnostics do not expose sensitive inputs | TASK-043's demo diagnostic uses fixed `PairingError.code` and stage labels. TASK-051's synthetic-secret regressions exercise pairing, RPC and transfer errors; `SECURITY.md` defines all six categories and the redaction-by-default rule. | InfraZero has no logging subsystem. Applications remain responsible for their logs; any future diagnostics API must redact by default. Arbitrary application logging is outside library control. |

Required outer assertions for every rejection case: no handler invocation; no authorization state is created or retained; no capability/private key appears in public error or log data. Maintain positive authenticated-call tests so fail-closed behavior does not become silent universal denial.

Binary transfer runs on a dedicated ordered byte connection and is not an authorization layer. It rejects malformed, oversized, out-of-order, duplicate, incomplete, timed-out and digest-mismatched transfers before invoking the receiver callback. Its memory bounds are per transfer and per peer direction; applications still need authenticated authorization before accepting content, application-level storage limits, and commit acknowledgements when remote persistence matters. `send()` confirms local frame acceptance only.

## Provider-specific policy

Optional connectivity interfaces expose discovery, opaque signaling, caller-selected ICE policy and connection lifecycle. Provider identifiers, signals and ICE configuration do not prove identity or grant capabilities. A provider must preserve the exact channel-bound WebRTC connection for browser pairing; a generic transport alone cannot satisfy pairing. The application owns provider selection, signaling limits, subscriptions and delivered connections, and closes the provider and connections separately. TASK-047's in-process fixture is contract evidence only; no provider or signaling service is security-approved by it.

- **Direct browser WebRTC:** the handoff's reference path. Authentication binds to the live peer connection by matching the connected transport's remote certificate hash to active remote SDP and reading the local fingerprint from active local SDP. TASK-043's packed Chrome Canary 160 and Safari 27.0.1 runs passed local pairing/RPC/event flow. [ADR-007](decisions/ADR-007-browser-webrtc-authentication-binding.md) remains proposed pending independent review and remaining lifecycle/security gates. The bare-channel adapter currently provides no authenticated binding capability. Signaling is untrusted and separately configured; no InfraZero signaling service/default is selected yet.
- **PeerJS:** `peer.id` and connection metadata are not identities. The API exposes connection objects, but InfraZero must verify the exact peer-connection/channel binding and fail closed until its independent-context test passes.
- **Trystero:** upstream documents persistent `userId` identity and DTLS fingerprint checking. These are candidate hooks, not InfraZero evidence. Validate them against InfraZero's invitation, session and live-connection contract before enabling secure RPC.
- **Any provider without an available, reviewed binding hook:** mark unsupported for authenticated RPC; do not fall back to display name, peer ID, room membership, relay encryption or transport encryption as authorization.
- **Bare, Holepunch and Node.js:** outside browser MVP security acceptance. Each is an independent runtime/provider decision with its own threat model and evidence gate.

## Non-goals and residual risks

The browser MVP does not promise a sandbox for application handlers, protection after origin compromise, continuous browser availability, durable browser identity storage, guaranteed signaling/relay/TURN availability, unrestricted Internet reachability, cross-adapter interoperability, or automatic service failover. A Web Worker is not a security boundary for arbitrary untrusted code. Browser suspension, local storage eviction, network/firewall policy and traffic metadata remain explicit limitations.

Before release, complete the remaining lifecycle/security cases above against the InfraZero implementation and each advertised provider. PocketDB tests are reference material, not evidence that InfraZero passes them. See [TASK-005](../board/done/TASK-005-model-browser-peer-threats-and-invariants.md), [TASK-038](../board/done/TASK-038-specify-browser-webrtc-channel-binding.md), [TASK-012](../board/done/TASK-012-implement-secure-browser-peer-identity-and-pairing.md) and [TASK-013](../board/done/TASK-013-implement-registered-bounded-rpc.md) for the execution boundary.
