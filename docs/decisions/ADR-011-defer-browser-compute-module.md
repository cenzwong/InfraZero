# ADR-011: Defer a generic browser compute module

- Status: accepted
- Date: 2026-11-28
- Decision owners: InfraZero programme
- Related tasks: TASK-015, TASK-019, TASK-020, TASK-025

## Context

The Remote Calculator already invokes named application functions through authenticated, capability-checked RPC; its `left + right` workload is not CPU intensive. The photo-frame app has bounded revision/asset operations and no compute bottleneck, worker, WASM or GPU requirement. Handoff v2 explicitly prohibits arbitrary remote code execution and places WebGPU after the browser MVP.

WebGPU capability is optional at runtime; the standard permits `requestAdapter()` to return `null` and a device to be lost. WebAssembly exposes host operations through embedder-provided imports, making import design and limits part of the host security boundary. Sources and test criteria are in [`REGISTERED-COMPUTE.md`](../research/REGISTERED-COMPUTE.md).

## Decision

Defer the generic compute module. Do not add a worker helper, WASM/WebGPU dependency, AI/model download, compute package, or compute-specific RPC API. Keep fixed remote methods and their validation, execution, limits and cancellation in the consumer application. Never accept uploaded JavaScript or WASM for remote execution.

## Alternatives considered

- Add a shared compute API now: rejected because no consumer workload justifies another registration/execution abstraction over existing bounded RPC.
- Add a Web Worker/WASM execution layer now: rejected because no expensive task or performance target exists and no worker lifecycle/security contract has been validated.
- Add WebGPU/AI acceleration now: rejected because no GPU workload is demonstrated; adapter presence and device lifetime are runtime-dependent.
- Allow arbitrary code upload: rejected by handoff v2's explicit trust boundary.

## Consequences

- Browser MVP remains independent of worker, WASM, WebGPU and AI packages.
- The Remote Calculator remains evidence for RPC method registration, not a generic compute service.
- Unsupported compute hardware is outside current support. A future consumer must provide a CPU fallback with equivalent semantics or a typed unsupported result.
- Reconsider only after a consumer provides measured workload, limits, cancellation, security and hardware/runtime acceptance as specified in `docs/research/REGISTERED-COMPUTE.md`.

## Validation evidence and limits

Reviewed the handoff's optional compute boundaries, both current consumer implementations and TASK-019/TASK-020 workload evidence. Reviewed the W3C WebGPU and WebAssembly 3.0 core specifications on 2026-11-28. No prototype, browser feature test or performance benchmark was run because no qualifying consumer workload exists.
