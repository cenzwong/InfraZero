# Holepunch component assessment

**Reviewed:** 2026-11-28  
**Decision:** Defer adoption; no component or dependency added  
**Task:** TASK-028; independent of Bare and Pear

## Workload fit

The demonstrated InfraZero workloads are browser Remote Calculator RPC/events and a browser photo frame with one administrator, revisioned playlist updates, bounded asset transfer and IndexedDB persistence. The frame already communicates over the browser WebRTC provider. Neither workload currently needs a native discovery overlay, append-only replicated storage, shared multi-writer state, or a distributed filesystem. The photo frame's current single-writer data does not justify adopting a second replication and storage model.

## Component matrix

The project metadata and documentation below were reviewed on the date above. Versions are snapshots, not dependency pins or support commitments. License findings are package/repository declarations and do not replace a complete transitive review.

| Component | Relevant workload/API | Version and license evidence | Runtime/packaging evidence | Decision |
|---|---|---|---|---|
| Hyperswarm | `new Hyperswarm()`, `join(topic, {server, client})`, `connection` event yields a duplex `NoiseSecretStream`; topic is 32 bytes and connection count defaults are configurable. | `4.17.2`, MIT in upstream package metadata. Its package conditionally resolves `events` and `process` to Bare modules. | Official Pear reference explicitly documents the npm package against Node and Bare. This is native discovery/encrypted stream networking, not browser WebRTC. Pear distribution is not required by this package/API evidence. Browser compatibility is unverified. | Defer until a named native workload needs discovery. No browser adapter proposal. |
| Hypercore | `new Hypercore(storage)` creates an append-only log; documented features include sparse replication and signed Merkle-tree verification. | Upstream `main` package snapshot `11.40.5`, MIT; upstream releases page showed `11.40.4` on 2026-11-28. These snapshots are not an adoption pin. | Package metadata has Bare conditional module resolution and a Bare test script. This is not proof of browser bundling or interoperability with InfraZero protocol. | Defer: current photo-frame playlist is single-writer and does not need append-only replication. |
| Hyperbee | `new Hyperbee(store)` exposes key/value operations over a Hypercore-backed append-only B-tree. | `2.27.3`, MIT in upstream package metadata. | Package metadata includes a Bare conditional `process` mapping and Node/Bare test scripts; requires Hypercore and its storage stack. Browser consumer and data migration have not been tested. | Defer: no demonstrated replicated key/value workload. |
| Hyperdrive | Provides a secure real-time distributed filesystem; package composes Hyperbee, Hyperblobs and Hypercore. | `13.3.4`, Apache-2.0 in upstream package metadata. | Package metadata includes Node and Bare test scripts. Native P2P file replication differs from the browser app's bounded per-asset transfer plus app-owned persistence. | Defer: no shared filesystem or offline distribution requirement in current consumers. |
| Autobase | Package describes a multi-writer data structure on Hypercore. | `7.28.2`, Apache-2.0 in upstream package metadata. | Package includes a Bare test script and Hypercore/Hyperbee dependencies; this does not establish browser support or InfraZero protocol compatibility. | Defer: no current multi-writer conflict-resolution workload. |

No POC was run: none of these components maps to a validated current workload strongly enough to justify dependency installation or integration. Thus this review makes no execution, protocol interoperability, browser support, performance, or security claim for them.

## Pear and Bare separation

Official Pear documentation describes Bare as the runtime and Pear as an application platform/distribution layer. Its P2P examples describe Hyperswarm as a normal package usable in both Bare and Node. These are separable choices: this assessment does not propose Pear distribution, Pear URIs, Bare, or an InfraZero integration. A future component ticket must name the workload and exact component/version and verify the chosen runtime independently.

## Decision and revisit criteria

Defer all Holepunch components. Keep the browser package free of these dependencies. Reopen only when an application demonstrates a concrete native discovery, append-only replication, replicated key/value, shared filesystem, or multi-writer workload. Then run one isolated POC with a pinned transitive lockfile, license review, runtime/platform matrix, protocol/security boundary analysis, and an explicit ADR. Keep Holepunch and Bare decisions independent.

## Sources

- [Pear P2P component reference](https://docs.pears.com/p2p/reference/)
- [Hyperswarm reference (documented against v4.17.2)](https://docs.pears.com/p2p/reference/building-blocks/hyperswarm/)
- [Hyperswarm upstream repository](https://github.com/holepunchto/hyperswarm) and [commit history](https://github.com/holepunchto/hyperswarm/commits/main)
- [Hypercore releases](https://github.com/holepunchto/hypercore/releases) and [upstream README](https://github.com/holepunchto/hypercore)
- [Hyperswarm package metadata](https://github.com/holepunchto/hyperswarm/blob/main/package.json)
- [Hypercore package metadata](https://github.com/holepunchto/hypercore/blob/main/package.json)
- [Hyperdrive package metadata](https://github.com/holepunchto/hyperdrive/blob/main/package.json)
- [Hyperbee package metadata](https://github.com/holepunchto/hyperbee/blob/main/package.json)
- [Autobase package metadata](https://github.com/holepunchto/autobase/blob/main/package.json)
- [Official Pear documentation: P2P chat](https://docs.pears.com/p2p/getting-started/build-a-peer-to-peer-chat/build-a-peer-to-peer-chat)
- InfraZero [workload review](../architecture/WORKLOAD-REVIEW.md) and [browser persistence review](BROWSER-PERSISTENCE.md)
