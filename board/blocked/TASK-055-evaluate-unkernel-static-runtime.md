---
id: TASK-055
title: Evaluate pinned Unkernel on standard static hosting
priority: medium
created: 2026-11-28
depends_on: []
labels: [P10, E10.1, runtime-linux]
---

# Goal

Make an evidence-backed feasibility decision before integrating a package.

# Context

[Portable Linux specification](../../docs/specs/portable-linux-runtime.md) and [proposed ADR-014](../../docs/decisions/ADR-014-optional-portable-linux-runtime.md).

# Scope

- Inspect pnpm/mise, Vite and Vitest conventions. Select an immutable SDK release/source revision and matching verified kernel, worker and distro assets. Record declarations, provenance and per-component licences and source obligations.
- Run an isolated real-browser spike for the base system and Alpine, ARM64 commands and proxy-free guest HTTP. Probe WASM, JSPI/fallback, worker, isolation, SharedArrayBuffer, quotas and CPU modes.
- Probe a standard Pages project subpath without custom isolation headers after deployment is authorised. Measure initial transfer/startup and record MIME, Range and any upstream full-image fallback costs. Record a go/no-go and update ADR-014 evidence.

# Acceptance Criteria

- [ ] Reproducible pin, upstream API and licensing inventory, local and Pages results or exact blockers are recorded.
- [ ] A proceed recommendation requires real single-CPU Pages boot without cross-origin isolation and proxy-free guest HTTP. A no-go leaves implementation in backlog.

# Implementation Notes

Pending.

# Validation

Use the mise-managed workspace for package commands. Record exact commands, pins, outcomes and browser evidence for the acceptance checks.

## Local investigation — 2026-11-28

Candidate, not an adoption decision: npm `unkernel@0.2.0-261128-df6d726`, registry integrity `sha512-nr1ci+83I3Fyfgkiem+Qyr3Eu8/ruk7Gw1IQJ+w+aU+ZVRiCIGG/1v5D1M4Keee3wmbTz9QqGNLZx1ZSHhlDOg==`; release tag `v0.2.0-261128-df6d726`. The `df6d726` suffix is not a verified full source commit. Bundled `dist/unkernel.wasm` is 11,878,570 bytes, SHA-256 `820bc1d4e6d38f09b4e258de42278f5e02d3bb4ab694961163f8dffc9e4e9f12`. The release manifest lists Alpine 3.24.4 image `alpine.erofs`, 4,046,848 bytes, SHA-256 `9d6c94d4bede21d514c1648d82a148b9033445de5e9cf2016ac1ba272b8ce961`; downloaded bytes matched. SDK ships web module and worker-related chunks; their individual hashes and exact source mapping have not been inventoried. The npm package declares `MIT AND GPL-2.0-only`, with MIT SDK, GPL kernel/base and separate third-party notices; Alpine image packages carry their own licences. Source provision, image component licences and obligations require independent review before distribution. No assets were committed.

A temporary clean install used `mise exec -- pnpm --dir /private/tmp/infrazero-unkernel-spike add --ignore-scripts --save-exact unkernel@0.2.0-261128-df6d726`. The checked-in exploratory harness under `tests/spikes/unkernel/` records how to reproduce these probes. In ego-browser Chrome 156.0.0.0 on macOS arm64, localhost, `crossOriginIsolated=false`, SharedArrayBuffer unavailable, JSPI/wasm/memory64 supported, reported storage quota 10 GiB, 256 MiB guest memory and no network backend: the base system booted single CPU, `uname -m` returned `aarch64`, and stop returned. Worker mode also booted and ran `uname` under that local configuration. A range-capable local server booted Alpine 3.24.4, ran `uname -m`, and a guest BusyBox `nc` server returned HTTP 200 and `hello-infrazero` via `vm.fetch` without a proxy. The measured `createKernel` calls were 101.3 ms base, 111.4 ms worker, and 77.8 ms in a subsequent warm Alpine run; these are local, partially cached observations, not cold-start or readiness benchmarks.

The normal Python static server returned 200 to a Range request and the SDK rejected the Alpine image with `server does not support Range requests`. A custom local server responded 206; the SDK made a 262,144-byte range request and a full 4,046,848-byte image GET during the observed warm run. This is not a Pages result or proof of a supported no-Range fallback. Cold transfers, memory costs and actual Pages MIME/Range behavior remain unmeasured. JSPI fallback, multicore, persistence quotas and additional browsers are unverified.

**Blocker and next action:** local results support continuing investigation, not a proceed recommendation. Standard GitHub Pages project-subpath deployment and publication are explicitly outside the current local plan and have not been authorized. An authorized owner must approve a specific repository/project Pages deployment and distribution of the pinned third-party artifacts after source/licence review; then test actual Pages headers, no-isolation Alpine boot, proxy-free guest HTTP and transfer costs. Complete source pin/licence/worker inventory and remaining probes. Until then no implementation task may claim the required proceed gate.

Board validation found 62 unique, acyclic tasks with resolved dependencies and no unmet ready dependencies; the Markdown link check found no missing local links. `git diff --check` passed for tracked changes.

On 2026-11-29 the owner elected to keep the optional Linux Pages investigation paused.
