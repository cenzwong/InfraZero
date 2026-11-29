---
id: TASK-003
title: Audit PocketDB extraction provenance and licenses
priority: critical
created: 2026-11-27
depends_on: []
labels: [P0, E0.1, extraction, security]
---

# Goal

Produce an implementation-ready file-level extraction map for the pinned PocketDB source.

# Context

See [candidate inventory](../../docs/EXTRACTION.md) and [reference evidence](../../docs/research/REFERENCES.md). The available source checkout was dirty at inspection; pin all audit claims to committed HEAD `393349a8301f32fecdd14b63b7896cfb24b59d57`.

# Scope

- Inspect exact transport, protocol, identity, remote-access and relevant test files at the pinned revision.
- For each candidate, record source path, license, database coupling, transitive dependencies, runtime assumptions, security invariants and regression tests to carry forward.
- Compare original and proposed generic APIs; mark keep, adapt, redesign or reject with reasons.
- Do not copy code in this task.

# Acceptance Criteria

- [x] Every proposed code extraction has exact file and test paths plus license evidence.
- [x] Database-specific symbols and security assumptions are identified per candidate.
- [x] No code is copied and the source checkout is unchanged.
- [x] `docs/EXTRACTION.md` is updated with findings and unresolved license questions.

# Implementation Notes

The pinned repository and candidate package manifests declare Apache-2.0. The inventory records paths, regression tests, API coupling, runtimes and the third-party Yjs dependency that would require a separate license review if considered for adoption. No code was copied.

# Validation

All 66 concrete source, test and package paths in `docs/EXTRACTION.md` passed `git cat-file -e` at `393349a8301f32fecdd14b63b7896cfb24b59d57`. The pinned root and six candidate package manifests were present. PocketDB `git status --short` was captured before and after this audit and the outputs matched at 41 existing entries. `git diff --quiet 393349a8301f32fecdd14b63b7896cfb24b59d57 -- packages/transport packages/protocol packages/remote-access packages/runtime packages/engine-yjs packages/node-client LICENSE package.json` passed. `git diff --check` passed. No donor tests were needed for this source inventory.
