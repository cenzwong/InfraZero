# Bare Runtime feasibility snapshot

**Reviewed:** 2026-11-29  
**Decision:** Defer; no production package or runtime claim  
**Scope:** TASK-027; separate from the Holepunch component decision in [ADR-013](../decisions/ADR-013-defer-holepunch-components.md)

## InfraZero workload and boundary

The current library is browser-first and has two validated consumers: Remote Calculator (authenticated RPC/events) and the application-owned photo frame (commands, playlist revisions, bounded assets and browser persistence). InfraZero identity uses Web Crypto ECDSA P-256 and SHA-256; its browser transport is WebRTC. The library has no Node headless service, no Bare adapter, and no requirement for a native always-on peer. The Bare result must not gate browser release.

## Reviewed evidence

| Area | Evidence | Result / limitation |
|---|---|---|
| Bare runtime | Official [Bare repository](https://github.com/holepunchto/bare) and [runtime package](https://github.com/holepunchto/bare-runtime); package version selected for the isolated probe: `bare-runtime@1.36.0`, Apache-2.0. | Version is an experiment pin only. Runtime API compatibility, supported target behavior and release policy were not executed or verified in this task. Pin exact versions for any future repeat. |
| Crypto | Official [`bare-crypto`](https://github.com/holepunchto/bare-crypto); probe pin `bare-crypto@1.15.4`, Apache-2.0. Its published documentation describes a Web Crypto subset and global installer. | The pinned Web Crypto provider rejected ECDSA P-256 generation in the 2026-11-29 Bare probe; SPKI and signature interoperability are not verified. Do not infer compatibility from a WebCrypto-shaped API. |
| Module resolution | Official [`bare-module`](https://github.com/holepunchto/bare-module) and Bare package documentation. Bare has its own module/runtime integration and package ecosystem. | The Node identity baseline passed; Bare needed encoding globals and a compatible transitive dependency override. Full RPC parity is not established. |
| Networking | Browser WebRTC is a separate InfraZero provider; the Bare runtime alone does not demonstrate browser-compatible transport. | No Bare/WebRTC or Bare/browser interoperability was run. No cross-runtime support claim is made. |
| License and dependency | Bare runtime and bare-crypto package metadata declare Apache-2.0. The runtime is modular and brings Bare-specific modules/platform artifacts. | A future adoption requires a complete transitive license and platform review for an exact lockfile. No dependency was added to InfraZero. |

## Initial isolated probe (historical)

Environment: macOS 27.0.1 (26A434), arm64; project Node.js `26.13.1` and pnpm `12.23.0` selected by `.mise.toml`.

Temporary harness location: `/private/tmp/infrazero-bare-spike`. It requested exact `bare-runtime@1.36.0` and `bare-crypto@1.15.4` pins and did not modify the InfraZero package or lockfile.

Command:

```sh
MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- \
  pnpm install --dir /private/tmp/infrazero-bare-spike --ignore-workspace
```

Result: failed before resolving or downloading the dependency graph with `ERR_PNPM_RESOLVING_NPM_RESOLVER_NETWORK_ERROR`; DNS lookup for `registry.npmjs.org` failed (`ENOTFOUND`/name resolution). No Bare executable was installed. At that point no Bare POC, Node comparison, authenticated RPC, performance measurement, native platform result or browser interoperability result existed. The subsequent identity retry is recorded in TASK-027. The Node version was observed through mise, but no comparable workload baseline was run.

The later retry restored registry access and recorded a lockfile and Node/Bare identity results. A compatible ECDSA provider is needed before an equivalent authenticated RPC workload can run. The probe must first verify ECDSA P-256 and SPKI/signature compatibility, then run the portable codec and authenticated RPC path over an explicitly named transport. Benchmark only after functional parity, with warmup, repetitions, payload sizes, latency distribution, CPU and memory methodology recorded. A build or API-shaped stub is not a substitute.

## Decision

Defer Bare integration. Current workloads do not require a persistent native node, the POC and security/crypto compatibility evidence are unavailable, and no named post-browser workload justifies paying the runtime and transitive dependency cost. Keep TASK-037 in backlog. Do not add Bare, Pear or Holepunch dependencies to the browser package. The retry installed the pinned dependencies but the pinned Bare Web Crypto provider rejected ECDSA P-256; Node identity passed. See [TASK-027](../../board/blocked/TASK-027-run-bare-runtime-feasibility-spike.md) for the exact experiment and remaining work. A named native workload and security and portability evidence remain necessary for adoption.

## Sources

- [Bare runtime](https://github.com/holepunchto/bare) and [`bare-runtime` package](https://github.com/holepunchto/bare-runtime)
- [`bare-crypto` documentation and package](https://github.com/holepunchto/bare-crypto)
- [`bare-module`](https://github.com/holepunchto/bare-module)
- [InfraZero identity implementation](../../src/identity.ts), [protocol codec](../../src/protocol.ts), [RPC implementation](../../src/rpc.ts), and [browser transport](../../src/webrtc.ts)
