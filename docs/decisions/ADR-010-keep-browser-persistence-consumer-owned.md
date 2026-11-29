# ADR-010: Keep browser persistence consumer-owned

- Status: accepted
- Date: 2026-11-28
- Decision owners: InfraZero programme
- Related tasks: TASK-019, TASK-020, TASK-024, TASK-041, TASK-042

## Context

The photo-frame consumer has a demonstrated need for storing its own image assets and revisioned playlist. Its IndexedDB layer is coupled to photo MIME validation, app IDs, a 16 MiB item cap, 64 MiB aggregate cap, and its snapshot/recovery contract. The calculator has no persistence requirement. No second consumer uses the same persistence abstraction.

IndexedDB transaction semantics can support an atomic app-level commit, but browser quota and durability remain user-agent controlled. OPFS is another origin-private, quota-managed API; its synchronous file access handle is exposed in dedicated workers. InfraZero has no demonstrated generic storage schema or recovery contract. Details and evidence are in [`BROWSER-PERSISTENCE.md`](../research/BROWSER-PERSISTENCE.md).

## Decision

Keep persistence in each application. Do not create an InfraZero IndexedDB, OPFS, object-store or persistence package and do not add a runtime dependency. The photo-frame app may continue using its current IndexedDB implementation under its own caps, transaction/rollback behavior and recovery rules. Treat storage failure as a failed commit, retain the previous state, and state clearly that local browser storage is not a backup guarantee.

## Alternatives considered

- Add a generic IndexedDB package: rejected because current schema, asset limits, recovery and user-facing errors are consumer-specific and only one consumer needs storage.
- Replace IndexedDB with OPFS: rejected because no file-scale or performance need is demonstrated, no worker-based lifecycle exists, and OPFS does not remove quota/eviction constraints.
- Silently fall back to memory when storage fails: rejected because it would imply persistence when state would be lost on reload.

## Consequences

- Generic binary transfer stays independent from asset persistence.
- Browser storage limits, export/import and recovery UX remain owned by applications.
- Current InfraZero evidence does not claim cross-browser quota behavior, persistent-storage grants or backup guarantees.
- Revisit only with a second shared consumer or measured storage/performance requirement and browser-specific failure tests.

## Validation evidence and limits

Reviewed TASK-019, TASK-041 and TASK-042 records, photo-frame specification and source, existing fake quota/rollback tests, W3C IndexedDB, WHATWG Storage and WHATWG File System standards on 2026-11-28. Existing task evidence records a Chrome 156 reload path; no new test, browser quota stress, OPFS experiment or export/import implementation was performed.
