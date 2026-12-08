# ADR-013: Defer Holepunch component adoption

- **Status:** accepted
- **Date:** 2026-11-28
- **Decision owner:** InfraZero maintainers
- **Scope:** Hyperswarm, Hypercore, Hyperbee, Hyperdrive and Autobase as optional providers/data modules

## Context

InfraZero's current supported consumers are browser applications. The Remote Calculator uses authenticated RPC/events. The photo frame uses a single administrator, revisioned application state, bounded asset transfer and application-owned IndexedDB persistence. Neither workload requires native topic discovery, an append-only replicated log, a replicated key/value store, a shared filesystem, or multi-writer state.

## Decision

Defer adoption of Holepunch components. Keep the browser package free of these dependencies. Bare, Pear, and Holepunch components remain independent decisions; use of a component must not imply use of Bare or Pear. Any future proposal must identify a concrete workload, exact version and transitive lockfile, license and platform evidence, protocol/security boundary, isolated POC, and separate ADR.

## Alternatives considered

- **Adopt Hyperswarm for browser discovery:** rejected because its documented runtime path is Node/Bare and no browser compatibility is documented or tested; current browser transport already uses WebRTC.
- **Adopt Hypercore/Hyperbee for photo-frame persistence:** rejected because the current single-writer playlist and app-owned browser persistence do not need the additional append-only replication model.
- **Adopt Hyperdrive or Autobase:** rejected because neither current consumer needs a shared filesystem or multi-writer replicated state.
- **Defer until workload evidence exists:** selected.

## Evidence and limitations

Official documentation and repository metadata were reviewed on 2026-11-28; a POC was not run because no current validated workload justified adding or installing a component. Version snapshots, runtime facts, and evidence limits are recorded in [the Holepunch assessment](../research/HOLEPUNCH-COMPONENTS.md). No security, performance, interoperability, or browser support claim is made.

## Revisit criteria

Reopen when an application demonstrates a native networking or replicated-data requirement. Evaluate one component for that workload in isolation with exact runtime, version, transitive package, platform and license evidence. Do not bundle unrelated Holepunch components or Pear distribution into the proposal.
