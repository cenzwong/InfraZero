# ADR-004: Generic protocol and security preservation

- Status: accepted
- Date: 2026-11-28
- Decision owner: InfraZero maintainers

## Context

PocketDB protocol v1 includes database-oriented request fields. Its authentication implementation binds identity and invitation capabilities to the WebRTC peer/channel and covers expiry, replay and revocation. InfraZero needs generic communication without weakening those guarantees.

## Decision

Define a versioned, bounded generic envelope and explicit RPC semantics. The draft browser identity uses ECDSA P-256/SHA-256, a SHA-256 fingerprint of public SPKI bytes, and non-extractable private `CryptoKey`s persisted through the small browser IndexedDB identity store. A signed, expiring, single-use invitation carries an opaque service/operation scope and a random 256-bit bearer secret. The mutual five-message pairing transcript binds both stable identities, both peers' reciprocal local/remote DTLS certificate fingerprints, fresh nonces, invitation scope/expiry and protocol version. The invitation bearer is proved with HMAC-SHA-256; identities sign the canonical bounded transcript with domain-separated ECDSA signatures. See the exact payload contract in [PROTOCOL.md](../PROTOCOL.md).

Security responsibilities have three layers: InfraZero Core owns mandatory identity, channel binding, protocol validation, RPC capability authorization and session lifecycle; application-selectable policies own provider, signaling, ICE, finite resource budgets, timeouts and cooperative cancellation options; applications own business authorization, data governance, transactions, idempotency, side effects, compensation and their own logging. Configuration cannot disable core security invariants. Discovery/signaling is provider-agnostic and no centralized service is mandatory.

For RPC, the successful session/capability check immediately before handler invocation is the authorization linearization point. Queued work, if introduced by a later design, must revalidate before dispatch; the current facade rejects at capacity and does not queue. `AbortSignal` is cooperative. InfraZero does not promise rollback of already-dispatched side effects or automatic retry after an unknown outcome.

Keep authentication and authorization ahead of application handlers; reject malformed, oversized, unauthenticated and out-of-scope messages. PocketDB is a downstream WIP consumer and will refactor to consume InfraZero; its compatibility choices do not gate the InfraZero browser library. The raw generic transport remains unauthenticated; the TASK-013 RPC facade gates registered method handlers on the authenticated session returned by TASK-012.

## Alternatives considered

- Reuse the PocketDB wire format unchanged: rejected as the permanent generic API because database concepts leak into core.
- Drop or simplify authentication during extraction: rejected because it weakens donor guarantees.
- Design a broad service schema before a working consumer: rejected to limit premature abstraction.

## Consequences

Security test vectors and negative-path tests are release gates. RPC uses timeouts, bounded concurrency/payloads, structured errors and explicit cancellation/outcome semantics. Existing limits are per peer; TASK-045 specified the shared local-budget contract in [the resource budget design](../RESOURCE-BUDGETS.md), and TASK-046 implements optional connection, RPC and transfer reservations. Current unit/integration checks and the budget-enabled local Safari/Chrome Canary harness pass; defaults remain unvalidated against application workloads and broader workload and release evidence remains open; these are local in-memory protections, not distributed quotas. M5 remains open for implementation evidence and independent review; accepting this architectural contract does not accept residual risk or authorize release.

TASK-044 added deterministic authorization-change and cooperative-cancellation regressions. TASK-046 adds shared resource-budget accounting, and the latest package check passed 19 files / 127 tests. Local browser evidence includes a 262,181-byte dedicated budgeted transfer and 12 authenticated connection cycles; defaults are not workload-tuned. This remains engineering evidence, not the independent review required by M5.

## Validation evidence

RFC 6979 Appendix A.2.5 supplies the P-256/SHA-256 verification vector used by `tests/identity.test.ts`. TASK-012 passed `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` with 6 test files / 47 tests and a TypeScript build. Its public-facade two-peer harness passed in Chrome Canary `159.0.0.0` and Safari `27.0.1`, with local SDP and no ICE servers. TASK-013 passed the same package check with 7 files / 57 tests and a Chrome Canary `159.0.0.0` authenticated RPC harness. A later packed Safari 27.0.1 failure was localized and fixed under TASK-043; the rebuilt artifact passed calculator RPC and subscribed event delivery in Safari 27.0.1 and Chrome Canary 160.0.8189.0. The current harness covers positive method calls, capability and method rejection, malformed and oversized payloads/frames, hard-limit overrides, active and pending capacity, duplicate active/completed IDs, handler error sanitization, abort, timeout, disconnect cleanup and expired/revoked/disconnected session rejection. These are local checks, not public-network or release acceptance. The architectural decision is accepted; broader release gates remain open.

## Known limitations

The protocol remains draft/unreleased. Issuer revocation and one-use state is in memory and does not survive reload; IndexedDB identity persistence is origin-scoped and does not protect a key from same-origin script. The detailed DTLS statistics probe has Chrome evidence; the active-SDP/live-certificate pairing facade has local Chrome and Safari packed-consumer evidence only, without public signaling or internet reachability. The generic transport can still be used without authentication; application code must use the RPC facade for registered authenticated methods. PocketDB's later refactor is not a prerequisite for this implementation.

## Reversibility

Versioned messages permit compatible future evolution; published protocol versions require an explicit migration policy.
