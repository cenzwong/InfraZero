# Registered browser compute feasibility

**Review date:** 2026-11-28  
**Decision:** Defer a generic compute/worker/WASM/WebGPU module. See [ADR-011](../decisions/ADR-011-defer-browser-compute-module.md).

## Workload evidence

- The Remote Calculator registers a fixed `calculator.add` handler and an unauthorized `calculator.admin` handler in [`examples/remote-calculator/remote-calculator.js`](../../examples/remote-calculator/remote-calculator.js). The demo computes `left + right` after capability-checked RPC. It demonstrates named application functions, not a need for a shared compute API.
- The photo-frame app registers bounded snapshot/delta and navigation handlers in `examples/remote-frame/remote-frame.js`; its work is revision validation, playlist operations and storage/transfer orchestration. No app-owned CPU-intensive algorithm, worker, WASM module, or GPU workload is present in either consumer (`docs/architecture/WORKLOAD-REVIEW.md`).
- Handoff v2 §19 restricts remote computation to explicitly registered trusted functions and rejects arbitrary remote JavaScript/WASM execution. Section 20 makes WebGPU a later optional capability. Section 26 lists optional worker utilities, trusted registration and WASM, but says compute and WebGPU do not gate browser MVP.

No real workload currently requires an InfraZero compute API. Extending RPC would duplicate its fixed-method/capability contract; accepting uploaded code would violate the handoff and expand the security boundary without a use case.

## Runtime and security boundary

The WebGPU standard makes adapter availability contingent on user-agent and system choice; `requestAdapter()` can resolve to `null`, and devices may be lost. A future WebGPU consumer must treat acceleration as an optional optimization and either use a separately validated CPU path or return a clear unsupported result. It must not infer GPU support from browser identity alone. [W3C WebGPU](https://www.w3.org/TR/webgpu/)

The WebAssembly core specification states that access to the host environment is provided by the embedder through imported functions and that the embedder is responsible for the security policy. That supports tightly bounded host imports for a justified module; it does not authorize arbitrary module upload or remove the need for authorization, resource limits, validation and cancellation. [WebAssembly Core Specification 3.0](https://webassembly.github.io/spec/core/)

InfraZero's existing registered RPC remains the only remote invocation primitive. Consumers own the method registry, capability mapping, input/output schema, work limits, cancellation and worker lifecycle. Web Workers must not be presented as a complete security sandbox. No AI model, WASM runtime, WebGPU dependency, worker helper or compute package is added.

## Re-entry criteria and verification plan

Reopen only when a consumer records a bounded computation that is too expensive or blocking in its present application-owned RPC handler. Before a package/API proposal, that consumer must provide:

1. one fixed function and versioned input/output schema; explicit authenticated capability and authorized caller set;
2. concrete maximum input/output bytes, CPU or wall-clock budget, concurrency and memory limits;
3. abort/deadline behavior and worker cleanup on disconnect, tab close and peer revocation;
4. a synchronous/main-thread baseline, an optional worker/WASM candidate, representative browser/device measurements and a threshold that justifies the added layer;
5. unsupported API/feature/adapter and lost-device behavior (validated CPU fallback for equivalent semantics or a typed unsupported error);
6. negative tests for oversized/malformed input, unauthorized invocation, cancellation, crash/restart, resource exhaustion, and attempts to supply code rather than invoke the registered function.

WebGPU is separately gated and must be justified by the same concrete workload, with adapter/device feature checks and device-loss recovery. AI/model download remains a separate product/security decision, not part of compute acceptance.
