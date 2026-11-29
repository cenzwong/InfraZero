---
id: TASK-024
title: Evaluate optional browser persistence modules
priority: medium
created: 2026-11-27
depends_on: [TASK-020]
labels: [P5, E5.2, research, storage]
---

# Goal

Choose whether an optional persistence module is justified and define its browser-specific contract and failure model.

# Context

The handoff names IndexedDB and OPFS as candidates but notes origin isolation, quotas and eviction; persistent storage is not an MVP gate.

# Scope

- Collect a specific consumer need and evaluate IndexedDB/OPFS support, quota, persistence request, export/recovery, worker constraints and browser differences.
- Separate object storage from transfer and database engine persistence.
- Produce a decision and test matrix; no implementation/package in this research task.

# Acceptance Criteria

- [x] Proposed storage contract identifies consistency, durability limits, quota/eviction behavior, export and error states.
- [x] Browser support evidence and fallback policy are documented.
- [x] No storage module is created without an approved consumer-backed decision.

# Implementation Notes

Recorded consumer evidence, tested browser boundary, error/fallback contract and evidence-gated OPFS assessment in `docs/research/BROWSER-PERSISTENCE.md`; ADR-010 keeps storage consumer-owned. Only the TASK-019 Chrome 156 local reload check is real-browser storage evidence. Fake IndexedDB tests cover atomic commit/quota rollback, but no real quota exhaustion, persistent-storage grant, OPFS, Safari storage, Firefox or Edge storage test exists. No persistence package or dependency was created.

# Validation

Reviewed the photo-frame source/spec/tests and the current W3C IndexedDB, WHATWG Storage and WHATWG File System standards on 2026-11-28. No implementation changed and no product tests were run. Storage feature claims beyond the recorded Chrome 156 reload path remain unverified; follow the future test matrix in `docs/research/BROWSER-PERSISTENCE.md` before advertising them.
