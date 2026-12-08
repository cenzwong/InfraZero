---
id: TASK-023
title: Evaluate optional Yjs state module
priority: medium
created: 2026-11-27
depends_on: [TASK-020]
labels: [P5, E5.1, research, state]
---

# Goal

Decide whether and how an optional Yjs state module should be built based on a demonstrated consumer requirement.

# Context

InfraZero's current independent workloads are the calculator and photo frame. The photo-frame application has one administrator that edits an ordered playlist; the frame stores a committed revision and requests a full snapshot when its base revision is unavailable. That does not establish concurrent multi-writer or offline-merge requirements. Handoff explicitly places CRDT state after application validation. PocketDB is a downstream WIP consumer that will refactor to use InfraZero later; its implementation and migration are outside this decision.

# Scope

- Inspect the calculator and photo-frame consumer contracts/tests for a demonstrated multi-writer, offline merge or conflict-resolution need.
- Review Yjs's maintained official API, licensing, dependencies and browser support, then assess where authenticated identity, authorization, persistence, quotas and document ownership would have to be enforced.
- Produce a small API proposal, consistency model, test plan and go/no-go/defer ADR.
- Do not implement or scaffold a package in this research ticket.

# Acceptance Criteria

- [x] Decision is supported by current InfraZero consumer source/test evidence and an official Yjs dependency/license/API/security review.
- [x] State consistency, offline/reconnect, authorization and persistence responsibilities are explicit.
- [x] If no current consumer justifies the module, record defer and create no package or InfraZero runtime dependency.

# Implementation Notes

Recorded an accepted defer in ADR-009 and source/API/license/dependency/security findings in `docs/research/YJS-STATE.md`. Reviewed current calculator and photo-frame source, the accepted photo-frame spec, and existing playlist/recovery/assets regression cases. Official Yjs docs/repository identify concurrent shared types, separate network/persistence providers, MIT license, `lib0` runtime dependency and `14.0.0-rc.29` on the reviewed `main` branch. No multi-writer/offline-merge requirement exists in InfraZero's current workloads; PocketDB implementation was not used. No package or dependency was created.

# Validation

Validation was a source, existing-test, specification, official-documentation and repository-metadata review. No product tests were run because no implementation changed. A future consumer-owned prototype is gated on documented concurrent-writer/offline-edit requirements; its evidence checklist is in `docs/research/YJS-STATE.md`.
