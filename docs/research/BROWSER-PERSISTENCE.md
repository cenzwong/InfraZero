# Browser persistence module feasibility

**Review date:** 2026-11-28  
**Decision:** Keep storage consumer-owned; do not create a generic InfraZero persistence module. See [ADR-010](../decisions/ADR-010-keep-browser-persistence-consumer-owned.md).

## Consumer evidence

The photo-frame app stores image bytes and its committed revision using IndexedDB in [`examples/remote-frame/asset-store.js`](../../examples/remote-frame/asset-store.js). It commits referenced assets and playlist state atomically, caps each image at 16 MiB and aggregate committed images at 64 MiB, and rejects a revision without its referenced assets. [`recovery.js`](../../examples/remote-frame/recovery.js) keeps the last committed revision, requests a snapshot when a delta base is missing, and prevents a replaced session from committing. The error policy retains the prior revision when the simulated quota write fails (`tests/remote-assets.test.ts`). These requirements, image validation, schema and user-visible recovery are specific to this consumer.

TASK-019 records a Chrome 156 local browser reload/re-pair check restoring the photo-frame state. IndexedDB fake tests cover atomic commit and quota rollback; no real browser quota exhaustion or quota-estimate test was run. No OPFS implementation or test exists. The only actual browser storage evidence is the specific Chrome check in TASK-019; Safari pairing evidence did not exercise storage. Firefox and Edge storage behavior are untested in this project.

## Browser API evidence

- IndexedDB transactions give the app atomic state/asset commits within a transaction scope. The Indexed Database API specification defines abort rollback, durability hints and `QuotaExceededError`; the default durability is a user-agent hint and should not be described as a hardware durability guarantee. [W3C IndexedDB 3.0](https://www.w3.org/TR/IndexedDB-3/)
- The Storage Standard describes usage and quota as implementation-defined estimates. Therefore quota estimates cannot be used as a reservation or guarantee. Default origin storage is best-effort unless the browser grants persistence. [WHATWG Storage Standard](https://storage.spec.whatwg.org/)
- The File System Standard defines a per-origin bucket file system and exposes synchronous access handles in dedicated workers. It is not a user-visible export destination. The standard plus storage algorithm does not establish browser support for the InfraZero workload; there is no local OPFS test. [WHATWG File System Standard](https://fs.spec.whatwg.org/)
- `navigator.storage.persist()` can change a bucket to persistent only after the user or user agent grants the `persistent-storage` permission. Storage estimates are implementation-defined; best-effort buckets can be cleared under storage pressure. The current workload does not request persistence. [WHATWG Storage Standard](https://storage.spec.whatwg.org/)

## Proposed app contract and fallback

The existing photo-frame IndexedDB contract is adequate only for its current 16 MiB per-image and 64 MiB aggregate limits, with these explicit limits:

| Concern | Current app contract / gap |
|---|---|
| Consistency | Commit the referenced assets and playlist revision in one IndexedDB read/write transaction. A stale, conflicting, missing-asset, aborted or over-budget commit does not replace the previous revision. |
| Durability | Origin-local browser storage, subject to user clearing, browser eviction and device failure. No cross-device backup guarantee. `persist()` is not requested and would still not be an export/backup. |
| Quota | Enforce app caps before commit; treat `QuotaExceededError` and generic transaction failure as commit failure; keep the prior revision usable. Quota estimates are advisory only. Real browser quota exhaustion is unverified. |
| Recovery | Restore only the last committed revision. Ask the authenticated admin for a full snapshot if a base revision is missing. Do not write auth secrets to storage. |
| Export | No user export/import flow is implemented. Any product that treats local files as irreplaceable must add an app-owned export and restore flow before promising backup. |
| Missing API | If IndexedDB is absent or opening/committing fails, report a storage-unavailable/error state and do not claim the new revision committed. There is no silent in-memory or OPFS fallback for durable state. |
| Worker constraints | Current app has no storage worker. OPFS synchronous access would require a worker and a different file recovery contract; it is unnecessary for the demonstrated workload. |

For future consumer browser qualification, test current supported browser versions for storage open/upgrade, transaction rollback, actual quota failure where safely reproducible, reload restoration, private-mode behavior and export/import. Until those checks run, do not advertise quota, eviction, Safari, Firefox, Edge or private-mode compatibility from the single Chrome 156 evidence.

## Decision boundary

Do not add persistence to InfraZero's transport library. IndexedDB manages this app's photos and playlist records, while InfraZero's binary transfer is independent of persistence. A future persistence module requires a second consumer that needs the same generic contract or a distinct performance/storage requirement that justifies OPFS, together with tests for browser variance and lifecycle failures. Storage remains an application decision; no empty package or storage dependency is created.
