---
id: TASK-006
title: Define transport contract and in-process adapter
priority: critical
created: 2026-11-27
depends_on: [TASK-001]
labels: [P1, E1.1, transport]
---

# Goal

Define and implement InfraZero's portable transport-connection contract and deterministic in-process pair from the handoff. Record that implementation's provenance. PocketDB is a future consumer and its WIP state must not gate the InfraZero core.

# Context

TASK-001 established an initial root-level API in `src/transport.ts`. The authoritative API direction is handoff §10.1. PocketDB is being refactored to consume InfraZero; its transport implementation is WIP and is not an acceptance dependency or compatibility contract for this task. Preserve provider neutrality, explicit message bounds and portable TypeScript types. Keep the current single root package.

# Scope

- Define peer ID, connection states (`connecting`, `connected`, `disconnected`, `failed`), state-event reasons/errors, message send/receive, disconnect and optional maximum-message semantics.
- Implement paired in-process connections with deterministic delivery ordering and cleanup.
- Document send completion, byte ownership, listener ordering/lifecycle, terminal states, typed local errors and the fact that provider peer IDs are not authenticated identities.
- Add tests for connected send, state transitions, disconnect idempotence, listener cleanup, byte limit boundaries and independent receive-buffer ownership.
- Establish mise as the source of truth for local Node.js/pnpm versions and use the same configuration in CI.

# Acceptance Criteria

- [x] Contract contains no PocketDB/database-engine concepts or runtime-specific imports and matches handoff §10.1 semantics.
- [x] In-process adapter satisfies the contract and deterministic tests cover the listed edge cases and byte ownership.
- [x] File-level provenance states that InfraZero's implementation is first-party, names the reviewed handoff and records that no donor source was copied.
- [x] Tests require no network service or browser environment; mise provides the pinned project toolchain in local setup and CI.

# Implementation Notes

Do not create a separate package unless workspace evidence supports it.

- Refined the first-party public connection interface in `src/transport.ts` to match handoff §10.1: remote provider ID, connecting/connected/disconnected/failed state model, optional known message bound, asynchronous send/disconnect, state changes, and typed transport errors.
- The in-process pair snapshots caller bytes, gives each listener an independent array, preserves send/listener order, enforces the frame bound, and disconnects both peers idempotently.
- Provenance: InfraZero's `src/transport.ts` was first authored under TASK-001 and refined under TASK-006; `docs/EXTRACTION.md` records the exact reviewed PocketDB reference paths/revision and that no donor code or package dependency was copied. PocketDB remains a downstream consumer under ADR-006.
- Added `.mise.toml` as the Node/pnpm source of truth, replaced `.node-version`, updated local setup and CI to use `jdx/mise-action`, and documented the local mise commands.

# Validation

Using Node `v26.13.1` and pnpm `12.23.0` selected by mise:

- `MISE_CACHE_DIR=/private/tmp/infrazero-mise-cache MISE_STATE_DIR=/private/tmp/infrazero-mise-state MISE_AUTO_INSTALL=0 /opt/homebrew/bin/mise exec -- pnpm format` — passed; formatted the workspace after contract/test edits.
- `MISE_CACHE_DIR=/private/tmp/infrazero-mise-cache MISE_STATE_DIR=/private/tmp/infrazero-mise-state MISE_AUTO_INSTALL=0 /opt/homebrew/bin/mise exec -- pnpm check` — passed formatting, lint, typecheck, 6 transport tests, 19 protocol tests (25 total), and TypeScript build.
- `mise exec -- node --version` — `v26.13.1`; `mise exec -- pnpm --version` — `12.23.0`.
- `ruby -e 'require "yaml"; YAML.load_file(".github/workflows/ci.yml")'` — parsed the workflow. CI statically selects `jdx/mise-action@v5` and runs install/check through `mise exec`; no hosted CI run was performed.
- Source scan found no PocketDB or Node built-in imports in `src/transport.ts`; tests import the public root entry and run without browser/network services.
- Local Markdown links, task front matter/dependencies/index and donor/source immutability were checked as part of the final board validation.

`mise install node@26.13.1 pnpm@12.23.0` could not refresh tool listings in this sandbox: DNS resolution is disabled and mise could not rebuild its user-level shim directory. Both pinned tools were already present and `mise exec` selected the exact versions successfully. This environment limitation does not affect the recorded local test run; a hosted CI execution remains unverified.
