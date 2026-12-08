# Architecture index

- [System boundaries and target shape](SYSTEM.md)
- [Transport and connection lifecycle contract](TRANSPORT.md)
- [Bounded binary transfer](TRANSFER.md)
- [Authenticated application events](EVENTS.md)
- [Browser workload architecture review](WORKLOAD-REVIEW.md)
- [Extraction inventory and provenance](../EXTRACTION.md)
- [Reference source inspection](../research/REFERENCES.md)
- [Decision records](../decisions/README.md)
- [Programme, milestones and dependency map](../planning/PROGRAMME.md)

The design direction comes from [handoff.md](../../handoff.md). The root library implements deterministic in-process transport, a direct WebRTC provider, a draft protocol codec, browser identity/pairing, authenticated RPC and events, bounded binary transfer, and connection lifecycle. Integration, portability and release gates remain open as recorded in the task board and programme.

The [portable Linux specification](../specs/portable-linux-runtime.md) describes a proposed optional execution layer alongside browser-native capabilities.
