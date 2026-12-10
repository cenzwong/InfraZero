# Release scope

## Browser MVP

The browser SDK includes a portable TypeScript API, deterministic in-process transport, direct WebRTC, and any discovery adapters with passing evidence. It provides bounded versioned communication, authenticated pairing bound to the live connection, registered RPC, observable lifecycle and best-effort direct events, broadcast and subscriptions.

Hello Peer proves the first transport slice. The Remote Calculator proves authenticated SDK usage. Release requires bounded binary transfer in the photo-frame consumer, a clean packed SDK install, browser compatibility and security documentation, and a static example rehearsal. PocketDB is WIP and its refactor is deferred until InfraZero's release gates are complete and the migration is scheduled. Its baseline and regressions are separate downstream work, not prerequisites for completing InfraZero (ADR-006).

Trystero and PeerJS require independent compatibility and security evidence to be advertised. A failed adapter is recorded as unsupported. Direct WebRTC acceptance and all mandatory browser gates in [the milestone table](MILESTONES.md) must pass. PocketDB wire/security compatibility is a separate downstream migration gate and is not implied by the browser library release.

## Experimental developer preview

The release owner declined a restricted experimental developer preview on 2026-11-29. The 2026-12-08 identity handoff updates the intended first public package to `infrazero@0.1.0` on npm under MIT, with SemVer and a changelog. The package remains private; no publication or release authorization is implied.

## General browser release

General release requires an application-usable provider-agnostic connectivity configuration, documented ICE/STUN/TURN policy, cross-device and cross-network evidence including direct-connect failure/relay behavior, an exact stable Chrome/Safari support matrix, complete security lifecycle regressions, explicit disposition of residual risks, independent security review and formal M5 approval. Keep M5 open until every applicable gate is proven; an experimental preview cannot satisfy these criteria.

## Explicitly optional or deferred

- Yjs distributed state, IndexedDB/OPFS storage, compute, WASM, WebGPU and AI: optional modules, each requiring a consumer-backed decision.
- Node.js headless runtime: a separate post-browser project, not a browser MVP dependency.
- Bare Runtime: isolated feasibility project and independent go/no-go/defer ADR.
- Holepunch components: independent provider assessments, not synonymous with Bare or Pear.
- Pear app distribution, OTA update mechanisms, URI scheme, full console, gateways, cross-runtime orchestration and automatic failover: out of initial scope absent separate evidence/approval.

## Release restrictions

The library must not require a user-managed backend or native runtime to run browser examples. Browser entry points must not import native-only dependencies. External package publication, GitHub Pages deployment and upstream repository modifications are not authorized by this local plan.
