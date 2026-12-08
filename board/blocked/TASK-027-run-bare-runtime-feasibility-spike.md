---
id: TASK-027
title: Run an isolated Bare Runtime feasibility spike
priority: low
created: 2026-11-27
depends_on: [TASK-011, TASK-012, TASK-013, TASK-020]
labels: [P7, E7.1, research, bare, non-blocking]
---

# Goal

Produce the handoff’s evidence-backed Bare Runtime go/no-go/defer decision without affecting browser MVP scope.

# Context

Handoff section 38 requires a minimal peer-to-peer InfraZero protocol/RPC exchange, Node.js comparison, compatibility/security/package/runtime evidence and a runnable POC. Bare is not mandatory.

# Scope

- Pin Bare and dependency versions/platforms; inspect licenses, release activity, module resolver and supported APIs.
- Build an isolated prototype outside the ordinary browser workspace and compare equivalent Node.js behavior.
- Test only the real capabilities in scope; prove browser interoperability only if a concrete transport genuinely supports it.
- Record performance methodology/results, failure modes and a go/no-go/defer ADR.
- No production adapter/package and no MVP dependency.

# Acceptance Criteria

- [ ] Runnable minimal Bare POC and comparable Node baseline are reproducible.
- [ ] Runtime/platform/API/license/package/security matrix is complete.
- [ ] Browser interoperability is either demonstrated or explicitly marked unverified/not supported.
- [ ] Decision can reject or defer Bare and leaves no empty runtime package.

# Implementation Notes

Early dependency research was recorded in `docs/research/PEAR-BARE.md`; `ADR-012` records the defer decision. The prior isolated install failed before dependency resolution due to registry DNS failure. A later registry metadata query succeeds with available network permissions; retry the isolated install, then execute the same portable codec and authenticated RPC workload in both runtimes with exact resolved versions. Do not report the Bare POC or Node comparison as complete. Keep TASK-037 in backlog unless a later completed evaluation records go.

# Validation

Attempted `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm install --dir /private/tmp/infrazero-bare-spike --ignore-workspace` on macOS 27.0.1 (26A434), arm64, Node 26.13.1, pnpm 12.23.0. It failed with `ERR_PNPM_RESOLVING_NPM_RESOLVER_NETWORK_ERROR` while resolving `bare-runtime@1.36.0`, because DNS could not resolve `registry.npmjs.org`. No Bare package, POC, Node comparison, benchmark, crypto check or native runtime test ran. Acceptance is incomplete. Unblock by restoring registry resolution, installing the exact pins, then running and recording the paired POC and baseline described in `docs/research/PEAR-BARE.md`.

Follow-up 2026-11-28: `mise exec -- pnpm view bare-runtime@1.36.0 version --json` returned `"1.36.0"` with network permissions. Registry metadata resolution is available; the isolated install and POC remain to be run. This optional task is ready to retry and does not gate the browser release.

## Retry — 2026-11-29

The previously missing temporary directory was recreated with exact `bare-runtime@1.36.0` and `bare-crypto@1.15.4`. `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm install --dir /private/tmp/infrazero-bare-spike --ignore-workspace` completed, resolving 37 packages on macOS arm64. DNS is no longer the blocker. The default resolution selected `bare-type@1.6.0`, which refused Bare 1.36.0 (`UNSUPPORTED_ENGINE`, requires >=1.37.0). An isolated pnpm override to `bare-type@1.3.0` (declared >=1.32.0) and `bare-encoding@1.0.3` made the real identity module load. The pinned manifest, override, lockfile and reproducible identity probe are in `tests/spikes/bare/`.

On the same copied `dist/identity.js`, mise-managed Node 26.13.1 generated an identity, exported 91-byte SPKI, produced a 64-byte signature, and verified it. Bare 1.36.0 with bare-crypto 1.15.4 and the encoding globals reached `createPeerIdentity` but returned `CryptoError NOT_SUPPORTED: Algorithm 'ECDSA' does not support the generateKey() operation`. Bare crypto's Web Crypto implementation lists HMAC and Ed25519 for key generation, not ECDSA. This is a compatibility finding for these exact pins and provider, not a claim about every possible Bare cryptography provider. No authenticated RPC, interprocess transport, browser interop, performance benchmark, or full platform/security/licence matrix was run. The accepted defer decision remains appropriate; do not substitute a fake identity implementation.

**Current blocker / unblock:** identify and review a real Bare-compatible ECDSA P-256 provider that supplies InfraZero's required Web Crypto semantics, SPKI and signature format and non-extractable key behavior, or establish another independently justified compatible route. Then run the same authenticated peer-to-peer RPC workload and Node comparison, complete the matrix and performance methodology. Until that is proven this optional task remains blocked; it does not gate browser release.

Reproduction check: copied the committed probe, lockfile and current `dist/` into a fresh `/private/tmp/infrazero-bare-repro`, installed with `mise exec -- pnpm --dir /private/tmp/infrazero-bare-repro install --frozen-lockfile --offline` using the available host pnpm store, then ran both probe commands. Node again passed and Bare again returned the ECDSA `NOT_SUPPORTED` error. A separate attempt to download Bare 1.39.0 and bare-crypto 1.16.1 was stopped while the runtime download remained incomplete; no conclusion about those versions is claimed. Board validation found 62 unique, acyclic tasks with resolved dependencies and no unmet ready dependencies; the Markdown link check found no missing local links. `git diff --check` passed for tracked changes.
