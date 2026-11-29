# InfraZero target architecture

## Product boundary

InfraZero is a library used by applications. It is not a database, runtime, managed cloud service, or mandatory console. Consumer applications own their product workflow; InfraZero owns reusable identity, transport, protocol and remote invocation capabilities. PocketDB is a possible downstream consumer; any refactor is deferred until InfraZero's release gates are complete and the migration is scheduled (ADR-006). The independently authored photo-frame workload is the second browser validation target before that release.

## Dependency direction

```text
Consumer applications (PocketDB, w3dding-frame, examples)
                         |
                         v
InfraZero public browser APIs and optional modules
                         |
                         v
Browser platform APIs and separately selected providers
```

InfraZero must not import PocketDB. Reference applications are development inputs, not runtime dependencies.

## Browser MVP shape

M1 delivers a bounded transport contract, deterministic in-process test transport and the direct WebRTC Hello Peer demo. M2 adds versioned envelopes, authenticated pairing, registered RPC, lifecycle handling and best-effort peer events. The Remote Calculator exercises the secure public API. Trystero and PeerJS are evaluated as discovery/connection adapters and must pass the same contract if included. Adapter support is conditional on measured compatibility and a documented default signaling/deployment story. No broad service registry, database engine, CRDT, storage system, compute engine, AI module, Node runtime, Bare runtime or gateway is required for this slice.

## Extraction boundaries

Extract only portable behavior that can be separated from PocketDB database concepts without weakening its security invariants. Keep database IDs, engine operations, SQL/KV semantics and UI administration in PocketDB. The reusable transport, codec, invitation/authentication, and bounded request patterns are candidate sources pending source-level provenance and regression tasks.

## Runtime and provider boundaries

The browser is the initial supported runtime. Runtime-specific dependencies must remain behind provider boundaries and out of portable/browser entry points unless verified safe. Browser support must not imply continuous availability: tabs and workers can be suspended, storage can be evicted, and WebRTC can fail under network restrictions.

Node.js headless is a separate post-browser project. Bare Runtime and Holepunch packages are not synonymous: evaluate Bare runtime viability independently from Hyperswarm/Hypercore ecosystem adoption. Both require explicit evidence and a separate decision. Neither is a browser MVP dependency.

## Evolution rule

Start with internal module boundaries and split publishable packages only when dependency, API, lifecycle, or distribution independence is demonstrated. This reconciles the handoff’s long-term package map with its explicit prohibition on empty or speculative packages.
