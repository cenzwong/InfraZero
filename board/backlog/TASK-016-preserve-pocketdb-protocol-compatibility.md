---
id: TASK-016
title: Refactor PocketDB to consume InfraZero
priority: low
created: 2026-11-27
depends_on: [TASK-015, TASK-022]
labels: [P2, E2.1, pocketdb, compatibility]
---

# Goal

When the downstream migration is scheduled, refactor PocketDB's host/client integration to consume InfraZero's released generic APIs while keeping PocketDB's protocol, authorization and database behavior in PocketDB.

# Context

PocketDB is a WIP downstream consumer that is expected to refactor to use InfraZero after InfraZero is complete. Its envelope and database/session authorization are application-specific; InfraZero generic RPC must not absorb engine semantics. Per ADR-006 this consumer-side migration is deferred and does not gate InfraZero completion or release.

# Scope

- Make the consumer-side changes in PocketDB so its host/client use InfraZero's public transport, pairing and RPC APIs where applicable.
- Keep SQL/KV operations, engine IDs, session policy, wire format and worker routing owned by PocketDB.
- Document mapping, unsupported operations and version compatibility in the PocketDB migration change.
- Do not add PocketDB-specific adapter code or dependencies to the InfraZero package.

# Acceptance Criteria

- [ ] Existing PocketDB host and client use the InfraZero public APIs with no unreviewed protocol change.
- [ ] Existing peer-bound auth and capability checks remain before database dispatch.
- [ ] Consumer API mapping and migration sequence are documented with exact source paths/revisions.
- [ ] InfraZero remains free of imports from PocketDB implementation packages.

# Implementation Notes

No actual integration has been run. Start only after InfraZero's browser release is complete and the downstream migration is explicitly scheduled. The current WIP checkout and pinned baseline are reference history; select and baseline the actual PocketDB migration revision then.

# Validation

Run PocketDB consumer tests, the relevant host/client regressions in an isolated integration setup, and security negative cases. Record exact revisions and commands in the downstream change; do not publish without separate authorization.
