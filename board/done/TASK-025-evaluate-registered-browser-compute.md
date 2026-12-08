---
id: TASK-025
title: Evaluate registered browser compute capability
priority: low
created: 2026-11-27
depends_on: [TASK-020]
labels: [P5, E5.3, research, compute]
---

# Goal

Determine whether an explicitly registered, trusted computation capability is justified by a real application workload.

# Context

Handoff sections 19 and 26 make compute optional and prohibit unrestricted remote code execution. WebGPU/AI are separate capability-dependent expansions.

# Scope

- Identify a concrete workload, trust model, input/output limits, cancellation, worker lifecycle and capability selection needs.
- Compare fixed registered functions/WASM with other approaches; do not accept arbitrary code upload.
- Produce a bounded proposal and go/no-go ADR; do not implement or scaffold compute/AI packages.

# Acceptance Criteria

- [x] Recommendation is based on a consumer workload and addresses authorization, isolation, quotas and cancellation.
- [x] Unsupported hardware/runtime behavior is defined.
- [x] No arbitrary remote execution or AI model download is introduced.

# Implementation Notes

Recorded an accepted defer in ADR-011 and consumer/runtime evidence plus re-entry criteria in `docs/research/REGISTERED-COMPUTE.md`. The calculator's `calculator.add` is a fixed RPC handler, not evidence for a shared compute package; the photo-frame workload has no demonstrated CPU-heavy computation. The WebGPU and WebAssembly standard review informs future adapter/device-loss handling and host-import limits. No compute code, test, benchmark, AI model, worker utility or dependency was added.

# Validation

Reviewed handoff v2 sections 19, 20 and 26, the calculator/photo-frame consumer source, the completed workload review, and the W3C WebGPU and WebAssembly Core 3.0 specifications on 2026-11-28. No product tests or prototype were run because no qualifying workload exists. The consumer-owned measurement, limits, security and unsupported-hardware test plan is documented in `docs/research/REGISTERED-COMPUTE.md`.
