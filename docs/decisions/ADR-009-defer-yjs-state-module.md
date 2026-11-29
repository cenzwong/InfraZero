# ADR-009: Defer a Yjs state module

- Status: accepted
- Date: 2026-11-28
- Decision owners: InfraZero programme
- Related tasks: TASK-020, TASK-023

## Context

Handoff v2 places optional replicated state after consumer validation. InfraZero's two current workloads do not demonstrate concurrent multi-writer state: the calculator is request/response, and the photo-frame workload has one playlist editor, monotonically increasing revisions, app-owned persistence and an explicit full-snapshot recovery path. PocketDB is a downstream WIP consumer that will refactor to use InfraZero later; it is not evidence or a dependency for this decision.

The official Yjs documentation describes shared data types for concurrent updates and conflict-free merging. Its network and persistence providers are separate modules. The reviewed official `main` package metadata declares MIT license, `lib0` as a runtime dependency and prerelease version `14.0.0-rc.29`; see [the research record](../research/YJS-STATE.md) for the sources and evidence boundary.

## Decision

Defer Yjs integration. Do not add a Yjs dependency, state API or empty package to InfraZero. Keep the photo-frame playlist model, authorization, persistence and recovery in its consumer. If a future consumer requires collaborative offline state, first prototype the CRDT model inside that application and bring forward the tested contract, provider choices and security limits for separate InfraZero review.

## Alternatives considered

- Add Yjs to the InfraZero root package now: rejected because neither current consumer needs multi-writer convergence, and this would add a generic state layer without demonstrated reuse.
- Add a standalone empty Yjs package: rejected because no supported API or consumer-owned integration exists.
- Replace the photo-frame revision model with Yjs: rejected because it would change a validated application contract without evidence of a concurrent writer requirement.

## Consequences

- InfraZero retains only its justified transport, identity, RPC, messaging, lifecycle and transfer abstractions.
- Applications remain responsible for state ownership, schema, authorization, persistence, merge policy and recovery.
- No Yjs runtime code, dependency or support claim exists in InfraZero.
- The decision can be revisited when an application documents offline concurrent editing and passes the evidence gates in `docs/research/YJS-STATE.md`.

## Validation evidence and limits

The decision uses the completed TASK-019/TASK-020 consumer and abstraction review, current photo-frame specification, consumer source and regression tests. Official Yjs sources were reviewed on 2026-11-28. No Yjs prototype or dependency installation was performed because no qualifying workload exists. This is a defer decision, not a benchmark or a rejection of Yjs for future consumer applications.
