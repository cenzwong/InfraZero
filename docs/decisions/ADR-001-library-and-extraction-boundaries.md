# ADR-001: Independent library and extraction boundaries

- Status: accepted
- Date: 2026-11-27
- Decision owner: InfraZero maintainers

## Context

The handoff defines InfraZero as an extraction-oriented infrastructure library and names PocketDB as a donor reference and intended consumer. PocketDB ADR-019 deferred generic service contracts due to insufficient independent service evidence. The project owner later clarified that PocketDB is WIP and will refactor against the completed InfraZero browser library; ADR-006 records that sequencing and keeps PocketDB outside the InfraZero browser release gate.

## Decision

Keep InfraZero independent. Applications depend on InfraZero; InfraZero never depends on PocketDB. Extract only code with recorded provenance, compatible licensing, portable boundaries and regression evidence. Generalise only as required by a real second consumer.

## Alternatives considered

- Expand PocketDB into the framework: rejected because it reverses the intended dependency direction and conflicts with PocketDB ADR-019.
- Reimplement everything: rejected because source-backed reusable behavior and regression tests exist.
- Copy entire donor packages unchanged: rejected because database-specific coupling and security assumptions may not be portable.

## Consequences

Every extraction task must preserve provenance, tests and security assumptions. Application-specific SQL, storage, worker engine and UI behavior remains in PocketDB.

## Validation evidence

PocketDB ADR-019 and its transport/protocol/runtime package boundaries were inspected at the revision recorded in `docs/research/REFERENCES.md`.

## Known limitations

No code has yet been extracted. License compatibility and file-level provenance still require an implementation-time audit.

## Reversibility

The boundary is stable; individual extraction choices remain reversible before public API release.
