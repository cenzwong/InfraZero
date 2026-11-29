# Yjs state-module feasibility

**Review date:** 2026-11-28  
**Decision:** Defer Yjs integration; no InfraZero package or dependency. See [ADR-009](../decisions/ADR-009-defer-yjs-state-module.md).

## InfraZero workload evidence

- The Remote Calculator exposes registered `calculator.add` and `calculator.admin` RPC methods in [`examples/remote-calculator/remote-calculator.js`](../../examples/remote-calculator/remote-calculator.js). Requests return a result and publish an event; the workflow does not keep shared editable state.
- The photo-frame consumer keeps a monotonically revisioned playlist in [`examples/remote-frame/playlist.js`](../../examples/remote-frame/playlist.js). Its administrator creates snapshots/deltas and the frame validates and commits them. `examples/remote-frame/remote-frame.js` exposes separate `admin` and `frame` roles. On a missing base revision, [`recovery.js`](../../examples/remote-frame/recovery.js) asks for a snapshot. There is no concurrent multi-administrator editing contract or offline merge requirement in the accepted [photo-frame workload specification](../specs/photo-frame-workload.md).
- Existing app-owned tests exercise revision sequencing, duplicate operation IDs, stale revisions, missing-base snapshot recovery, persistence and session replacement (`tests/remote-playlist.test.ts`, `tests/remote-recovery.test.ts`, `tests/remote-assets.test.ts`). This is evidence for the current single-writer application contract, not evidence that Yjs is implemented or that its CRDT semantics were tested.

Across both current consumers, no demonstrated need exists for concurrent document editing, conflict-free multi-writer merges or offline edits that later converge. The photo-frame revision protocol has a clear owner and recovery rule. Replacing it with a CRDT would add a second state model without solving an observed consumer problem.

## Yjs evidence and integration boundary

The official Yjs documentation describes shared types such as arrays and maps that synchronize concurrent updates and merge without conflicts. The official README presents Yjs as a modular system: connection providers carry updates and persistence providers store them for offline use; its documented browser examples combine those separate layers. The core package metadata on the reviewed `main` branch declares MIT licensing, a `lib0` runtime dependency, and version `14.0.0-rc.29` (a prerelease metadata snapshot, not an InfraZero pin). Sources: [Yjs introduction](https://docs.yjs.dev/), [official Yjs README](https://github.com/yjs/yjs/blob/main/README.md), [official package metadata](https://github.com/yjs/yjs/blob/main/package.json), [official license](https://github.com/yjs/yjs/blob/main/LICENSE).

Yjs supplies document update semantics; it does not define InfraZero application authorization, authenticated document membership, accepted writers, schema validation, application conflict policy, storage quotas, retention or recovery UX. A network provider is a separate choice with its own signaling and security review. Yjs updates must not bypass registered RPC capabilities or be broadcast merely because a peer authenticated at the transport layer. Adding Yjs now would bring an additional state API and `lib0` dependency without a supported application contract.

## Re-entry evidence

Reopen the decision only when an InfraZero consumer documents simultaneous writers or offline edits that must converge across peers. Before any package or runtime dependency is proposed, prototype the consumer-owned model and record:

1. document schema, writer membership, capability checks and revocation behavior;
2. concurrent insert, reorder, delete and duplicate-identity outcomes;
3. partition/reconnect convergence, snapshot/bootstrap and reload persistence;
4. malicious or oversized update rejection, per-document/aggregate limits and storage quota failure;
5. provider/signaling and persistence-provider choices, their versions/licenses, and browser support evidence.

The prototype should remain in the consumer until at least one real workflow passes those checks. A generic InfraZero Yjs package requires separate API/dependency justification and ADR.
