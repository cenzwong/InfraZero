# ADR-002: Browser-first runtime and progressive support

- Status: accepted
- Date: 2026-11-27
- Decision owner: InfraZero maintainers

## Context

The handoff makes static browser applications the entry point and explicitly schedules Node.js headless after browser validation. Bare and Holepunch are optional and independently gated.

## Decision

The initial supported runtime and release gate are browser-only. Node.js headless is a separate post-browser project. Bare Runtime and Holepunch packages are independent decisions; neither is a mandatory dependency. Browser entry points must not import native-only modules.

## Alternatives considered

- Ship browser and Node runtimes together: rejected for MVP because it expands scope before browser library validation.
- Require Bare as the native foundation: rejected absent compatibility, lifecycle, packaging and workload evidence.
- Treat Holepunch adoption as inseparable from Bare: rejected because transport/storage ecosystem and JavaScript runtime are separate choices.

## Consequences

Portable APIs and browser bundle boundaries must be tested early. Future runtimes need a demonstrated use case, compatibility matrix and separate ADRs.

## Validation evidence

This is directly specified by handoff sections 26–27, 34 and 38. No runtime has been implemented or tested in InfraZero.

## Known limitations

Browser availability, WebRTC reachability and storage durability vary by environment and remain measured limitations.

## Reversibility

Runtime support can be expanded without changing the browser-first contract if shared interfaces prove adequate.
