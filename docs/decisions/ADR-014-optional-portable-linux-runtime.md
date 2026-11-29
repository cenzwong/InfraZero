# ADR-014: Introduce Optional Portable Linux Runtime

- Status: proposed
- Date: 2026-11-28
- Decision owner: InfraZero maintainers

## Context

InfraZero's browser-native capabilities cover peer connectivity and application infrastructure. Some applications need existing ARM64 Linux CLI tools or local services. The [portable Linux specification](../specs/portable-linux-runtime.md) defines the proposed capability and its acceptance gates.

## Decision

Adopt Unkernel conditionally as an explicitly started execution provider in the optional `@infrazero/runtime-linux` package. Leave the root browser package dependency graph independent. Use a thin Linux-specific API and upstream guest facilities. Keep static hosting and local execution as the baseline in line with [ADR-005](ADR-005-optional-runtime-gates.md).

## Alternatives considered

Browser-native APIs, workload-specific WASM or Pyodide suit narrower workloads with less boot overhead. WebContainers and full-system emulation would require separate workload and compatibility evaluation. Remote execution introduces an operational dependency outside the baseline.

## Consequences

Opting in adds asset transfer, startup and emulation costs, browser feature and quota constraints, upstream API risk and redistribution obligations. PocketDB remains a downstream consumer with browser-native defaults.

## Validation evidence

Local candidate `unkernel@0.2.0-261128-df6d726` booted base and Alpine with one CPU and no cross-origin isolation in Chrome 156 on localhost, and guest HTTP passed without a proxy. The image URL failed when a local server ignored byte ranges. See [TASK-055](../../board/blocked/TASK-055-evaluate-unkernel-static-runtime.md) for hashes, evidence and limitations. Standard Pages deployment has not been authorized or tested. Require verified complete source and asset pins, real standard Pages single-CPU and proxy-free HTTP proof, persistent reload/reset and lifecycle evidence, core-only isolation, documented measurements and a component-specific licensing review. Upstream documentation is discovery input. See [Unkernel](https://github.com/pithings/unkernel).

## Known limitations

The support matrix, configuration defaults, asset delivery behavior, process semantics, isolation and performance are unverified. Scope is trusted local workloads.

## Reversibility

Applications choose the package explicitly. Defer adoption if the mandatory static-hosting or distribution gates fail.
