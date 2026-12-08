# ADR-006: Treat PocketDB as a downstream consumer of the browser library

- Status: accepted
- Date: 2026-11-28
- Decision owner: InfraZero project owner

## Context

The product direction makes InfraZero independent and has PocketDB use the generic library. PocketDB's local checkout is WIP and dirty; a clean baseline at its pinned revision could not be installed in this environment because its package pins pnpm 11.25.0, that version is unavailable locally, and the npm registry lookup returns `ENOTFOUND`. The project owner clarified that PocketDB will refactor to use InfraZero and that InfraZero should be completed first.

## Decision

Build and verify the InfraZero browser library against the handoff and its own browser workloads. Do not make PocketDB source, tests, clean-install baseline, compatibility adapter, or migration a prerequisite for the InfraZero transport, SDK, browser examples, package, or browser release candidate.

Defer PocketDB compatibility as downstream project P2 work until InfraZero is complete and PocketDB is scheduled to refactor. At that point, establish a fresh baseline against the actual migration revision; the current WIP baseline is historical evidence and not a prerequisite for InfraZero. TASK-016 then migrates PocketDB to consume the released InfraZero APIs; TASK-017 verifies PocketDB-owned wire and security behavior. These tasks concern PocketDB compatibility only and do not block InfraZero completion or release. No PocketDB repository is edited by this decision.

Before the browser candidate, review the public abstractions against InfraZero's authenticated Remote Calculator and independently authored photo-frame workload. This provides two application workloads without depending on PocketDB's WIP state. Keep database semantics, permissions, UI and protocol mapping in PocketDB.

## Alternatives considered

- Require a clean PocketDB baseline and integration before the browser release: rejected because an evolving consumer would gate the independent library and contradict the requested dependency direction.
- Delete PocketDB compatibility work: rejected because the handoff names PocketDB as an intended consumer and its existing behavior/security need an explicit follow-on migration record.
- Implement generic database/session behavior in InfraZero to unblock PocketDB: rejected because it would move application policy into the library and create premature abstractions.

## Consequences

The InfraZero browser release statement does not claim PocketDB compatibility. A donor baseline is a P2 migration prerequisite only if and when that migration is scheduled; the current WIP baseline is not an M0 or browser-MVP gate. The initial API remains generic and first-party; later PocketDB changes adapt to it while retaining database-owned protocol, authorization and worker behavior.

The browser release candidate still requires the Hello Peer/WebRTC path, authenticated SDK/example, photo-frame workload, final clean package consumer, browser/security matrix and release documentation. Node.js headless remains post-browser. Bare and Holepunch remain separate evidence-gated decisions.

## Validation criteria

- The dependency graph has no path from TASK-030, TASK-016 or TASK-017 to TASK-022.
- TASK-016 follows TASK-022; TASK-017 follows TASK-016 and requires a baseline for the actual migration revision. TASK-030 is historical WIP evidence and may need replacement.
- TASK-020 uses the Remote Calculator and photo-frame workloads and remains a prerequisite for TASK-021/022.
- Browser release claims exclude PocketDB interoperability until TASK-017 passes.

## Reversibility

The sequencing can be changed before browser release by updating this ADR and the task dependencies. No PocketDB code or protocol is changed by this decision.
