# ADR-005: Evidence gates for optional runtimes and ecosystem providers

- Status: accepted
- Date: 2026-11-27
- Decision owner: InfraZero maintainers

## Context

The handoff separates Node.js headless support, Bare Runtime, Holepunch providers and cross-runtime orchestration from the browser MVP. They have different compatibility and operational questions.

## Decision

Maintain independent work items and go/no-go ADRs for (1) Node.js headless, (2) Bare Runtime, (3) Holepunch networking/storage providers, and (4) cross-runtime gateways. None may block the browser MVP. Bare evaluation must compare with Node.js and prove an actual native workload, package resolution, lifecycle, security and browser interoperability where claimed. Holepunch components must be evaluated independently of Bare.

## Alternatives considered

- Make Bare mandatory for native support: rejected pending evidence.
- Adopt Pear distribution or update semantics by association: rejected; they are outside the handoff scope.
- Build a cross-runtime gateway preemptively: rejected absent an application requiring it.

## Consequences

Research spikes may run in parallel only if bounded and non-blocking. Failed or deferred gates close with evidence and do not create empty runtime/provider packages.

## Validation evidence

Handoff sections 3.1, 26.8–26.10, 27 and 38 specify the independence and evidence protocol. No spike has been run.

## Known limitations

Current compatibility, licenses, release cadence and API status of optional upstream technologies remain unverified in this workspace.

## Reversibility

Each adoption is separately reversible until its API and support commitment is released.
