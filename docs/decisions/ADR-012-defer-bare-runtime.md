# ADR-012: Defer Bare Runtime integration

- **Status:** accepted
- **Date:** 2026-11-28
- **Decision owner:** InfraZero maintainers
- **Scope:** optional post-browser Bare runtime only

## Context

The browser MVP is independent of Bare. The two validated consumer workloads use authenticated browser RPC/events and a browser photo frame. No native persistent-peer workload has been selected. InfraZero identity requires ECDSA P-256 and SHA-256 Web Crypto behavior; Bare's separate crypto module has not been shown to preserve those operations and formats.

## Decision

Defer Bare integration and keep TASK-037 inactive. Do not add Bare, Pear, or Holepunch packages to the InfraZero browser package. A future adoption requires a named application/workload, an isolated runnable Bare proof and equivalent Node baseline on exact pinned versions, verified identity and protocol compatibility, transitive license/platform review, security/lifecycle evidence, and an explicit go decision.

## Alternatives considered

- **Adopt Bare now:** rejected because no workload requires it and no native or compatibility evidence is available.
- **Reject Bare permanently:** rejected because a future native workload may justify an independent optional runtime.
- **Keep the evaluation evidence-gated:** selected; this preserves optionality without making Bare a browser dependency.

## Evidence and limitations

The initial install failed on DNS; a subsequent retry installed the pinned packages. A local Node identity comparison passed, but Bare 1.36.0 with bare-crypto 1.15.4 rejected ECDSA P-256 key generation, preventing the authenticated RPC POC. Browser interop, benchmarks and a full platform/security review remain unverified. See [Bare feasibility snapshot](../research/PEAR-BARE.md) and [TASK-027](../../board/blocked/TASK-027-run-bare-runtime-feasibility-spike.md).

## Revisit criteria

Reopen only after a specific native application requirement exists and package registry access permits the isolated POC. The POC must exercise the same portable codec, authenticated pairing/RPC semantics, limits and lifecycle in Node and Bare; security review and exact dependency/platform/license evidence must pass before implementation work is promoted.
