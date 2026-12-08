---
id: TASK-011
title: Design and implement the bounded generic message codec
priority: critical
created: 2026-11-27
depends_on: [TASK-001, TASK-005]
labels: [P1, E1.2, protocol, security]
---

# Goal

Define and implement a versioned, bounded generic communication envelope for peer handshake, RPC and events.

# Context

PocketDB `packages/protocol/src/protocol.ts` has database-oriented fields and fixtures. Do not silently reuse its wire format as the generic InfraZero protocol.

# Scope

- Specify envelope version, message type, correlation ID, typed payload/error shape and supported binary representation.
- Bound bytes, nesting, collection sizes and unsupported values before dispatch.
- Add golden fixtures and malformed/unsupported/oversized inputs.
- Document how a PocketDB adapter maps existing v1 messages without breaking them.

# Acceptance Criteria

- [x] Codec round-trips documented values and rejects malformed, unsupported, oversized, over-deep and invalid payloads deterministically.
- [x] Golden fixtures pin the initial generic version.
- [x] Database/engine identifiers are absent from generic envelope unless explicitly application-defined payload.
- [x] Protocol and compatibility docs describe version negotiation and error codes.

# Implementation Notes

Added a draft v1 union for hello/version negotiation, authentication phases, request/response, structured error, event, heartbeat and cancellation. Payload values support finite numbers, booleans, strings, null, byte arrays, arrays and plain records. The JSON wire codec uses tagged object/array/binary values, canonical code-unit ordering for object keys, fatal UTF-8 and unpadded base64url. Limits are 64 KiB encoded message bytes, depth 32, 4,096 values, 1,024 items per array, 256 object properties and 16 KiB per string. No PocketDB fields or source were copied. Compatibility docs specify carrying the original PocketDB v1 bytes opaquely until TASK-016/017 define an adapter; no wire translation is claimed.

# Validation

`pnpm format` and `pnpm check` passed on Node `v26.13.1` / pnpm `12.23.0`. The check passed format, lint, typecheck, 5 transport tests, 19 protocol tests and the TypeScript build. The protocol suite covers all message types, the exact golden JSON/binary vector, deterministic object ordering, binary round-trip, invalid types/fields, unsupported versions, invalid UTF-8/tags, size/depth/collection limits, cycles, unsupported values, and safe handling of `__proto__`. No property/fuzz-testing dependency is configured, so no fuzz result is claimed. No browser transport or PocketDB migration test was run; those remain later task gates.
