---
id: TASK-051
title: Document sensitive-data handling and safe error contract
priority: medium
created: 2026-11-28
depends_on: [TASK-012, TASK-013, TASK-043]
labels: [P4, E4.2, security, privacy, documentation]
---

# Goal

Define the sensitive-data handling contract for InfraZero APIs and prove library-generated errors/diagnostics do not echo secret or payload values, without adding a logging framework.

# Context

SR-05 accepts documentation and API safeguards. TASK-043 added a bounded demo diagnostic using fixed error codes and stage labels, while InfraZero core has no logging subsystem. Sensitive inputs include pairing invitations, bearer tokens, private keys, session credentials, RPC payloads and transfer contents.

Relevant finding: SR-05. References: TASK-043, [SECURITY.md](../../docs/SECURITY.md), and [ADR-004](../../docs/decisions/ADR-004-protocol-and-security.md).

# Scope

- Document where sensitive values enter and which APIs/errors must not expose them in URLs, error text, diagnostics or library-owned output.
- Inspect error construction and the Remote Calculator's fixed-code diagnostic; add regression tests for public error messages and diagnostic formatting where a stable test seam exists.
- State that applications own their logs, telemetry, storage and data governance; provide concise safe/unsafe examples for invitations and raw protocol payloads.
- Define redaction-by-default requirements for any future diagnostics API.

## Non-goals

- Do not add a logger, telemetry SDK, secret scanning service or application logging policy engine.
- Do not claim that InfraZero can control arbitrary same-origin application logging.

# Acceptance Criteria

- [x] SECURITY.md defines handling for all six named sensitive-data categories and the library/application responsibility boundary.
- [x] Regression tests prove current library-generated pairing/RPC/transfer errors do not interpolate secret tokens, keys, credentials or payload bytes.
- [x] Demo diagnostics continue to expose only fixed, documented code/stage values; source-backed checks cover that boundary.
- [x] A future diagnostics API is explicitly required to redact by default and carry regression coverage.
- [x] `mise exec -- pnpm check` passes and security-review evidence is updated without claiming independent sign-off.

# Implementation Notes

Use synthetic sentinels in tests only; never include actual user secrets. Do not create a logging abstraction merely to test that no logger exists.

# Validation

- `mise exec -- pnpm check` — required.
- Inspect the demo diagnostic path and relevant error constructors; record source locations and limits.
- No visual browser result is necessary unless the demo logging path or user-visible flow changes.

## Implementation and evidence

- Added synthetic-sentinel tests: `tests/pairing.test.ts` verifies an invalid invitation token is absent from the fixed `PairingError`; `tests/remote-calculator-integration.test.ts` verifies a thrown handler exception and RPC payload are normalized to `Remote handler failed`; `tests/transfer.test.ts` verifies a rejected transfer's bytes do not appear in `BinaryTransferError`.
- Source review: `src/pairing.ts` uses fixed `Peer authentication failed` and code/stage fields; `src/rpc.ts` maps handler exceptions to fixed messages; `src/transfer.ts` uses fixed bounded error messages. `examples/remote-calculator/remote-calculator.js` logs through `textContent` and reports pairing code/stage rather than invitation content. `tests/pairing.test.ts` also verifies generated private keys are non-extractable.
- `docs/SECURITY.md` now names pairing invitations, bearer tokens, private keys, session credentials, RPC payloads and transfer contents, defines the core/application boundary, includes safe/unsafe patterns, and requires redaction by default plus regression coverage for any future diagnostics API. No logger was introduced.
- `mise exec -- pnpm format && mise exec -- pnpm check` — **passed 2026-11-28**: formatting, lint, typecheck, TypeScript build, 16 Vitest files / 104 tests on Node.js 26.13.1 and pnpm 12.23.0.
- `docs/SECURITY-REVIEW.md` records the engineering evidence as non-independent; TASK-053 still requires an external reviewer. This task does not self-certify M5.
