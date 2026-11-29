# Remote photo-frame workload

**Status:** accepted planning specification for an independently authored second consumer. It defines workload behavior for TASK-019; it is not an implementation or a claim of browser runtime evidence.

## Decision and provenance boundary

Implement a new, independently authored browser consumer from this specification. Do not copy, adapt, or import code, CSS, text, or image assets from `cenzwong/w3dding-frame`. The handoff requires the photo-frame workload as a second consumer; it does not require migration of the reference application's source. The repository author has been identified, but the repository at `d8b3e3f387aa380431d4b71f8275c912f1cbf0e8` has no declared license. This route avoids needing a source-reuse grant.

The reviewed source is behavior evidence only: `reference/w3dding-frame/src/App.tsx` at the pinned revision. Record any new code and assets as independently authored, or record their own source revision, original path, license, modifications, and retained regression coverage before use. Do not derive a permission or license from public availability or repository authorship. If source reuse is proposed later, reopen the route decision and obtain separately recorded permission and license review first.

This route is accepted as a reversible programme decision under the project owner's instruction to resolve reversible engineering choices autonomously. It does not authorize external publication, donor changes, or source reuse.

## Workload outcome

Two independent browser contexts demonstrate that an application can use InfraZero's public library API to control a remotely hosted photo frame. The example remains static-hostable and browser-only. It exercises peer discovery and authenticated pairing, remote commands, bounded image transfer, persistent local assets, incremental playlist synchronization, and recovery after reconnection. All photo-frame policy and UI remain in the consumer application; InfraZero only supplies generic communication, identity, RPC/event, lifecycle, and transfer capabilities that are independently justified by this and the PocketDB consumer.

## Evidence boundary

Observed at the pinned reference revision: `src/App.tsx` switches between administrator and frame roles using `?mode=frame`; the frame creates a PeerJS peer and exposes its ID; the administrator connects by entered ID; local image files are converted to `ArrayBuffer`; a GitHub repository root can contribute JPEG/PNG/WebP/GIF URL entries; a `PLAYLIST_UPDATE` sends the entire current list; the frame replaces its current list; and the frame advances automatically every 15 seconds. The source declares a `COMMAND` message shape but the inspected frame handler does not implement remote commands.

Not established by that source: authenticated pairing, incremental deltas, durable local assets, bounded/integrity-checked transfer, reconnection recovery, duplicate/stale update handling, or automated regression tests. These are workload requirements from handoff §22.4 and this accepted consumer contract, not donor implementation claims. `next`/`previous`, revision identifiers, the storage policy, and the initial resource limits are application decisions introduced by this specification and remain subject to the acceptance tests below.

## Roles and behavior

### Administrator

- Connect to one explicitly selected frame through the supported InfraZero invitation/pairing flow. A discovered peer identifier alone must not grant control.
- Add image files selected by the user and HTTPS image URLs. The reference's observed GitHub-root image import is an input convenience, not a required dependency; if retained, it stays application-owned and uses ordinary browser fetch/error handling.
- Show a local preview and ordered playlist. Allow add, remove, reorder, clear, and synchronize operations.
- Issue `next` and `previous` display commands. Report connection, transfer, acknowledgement, and rejection states without claiming success before the remote frame confirms the committed revision.
- Keep the current editable playlist in the administrator context. The frame's stored copy is authoritative for offline display; there is no server-side account or shared database.

### Frame

- Start in a display role selected by a stable application route or query parameter and establish an InfraZero identity without requiring a backend.
- Accept control only from the paired administrator session. Reject malformed, unauthorized, stale, duplicate, or unsupported application messages without changing the displayed or persisted playlist.
- Display the ordered playlist, advance automatically every 15 seconds while at least one item is available, and apply administrator `next`/`previous` commands. Pause advancement when the playlist is empty or the document is not visible; resume from the current item when visible again.
- Persist received image bytes and the last committed playlist revision in browser-managed local storage (IndexedDB is the initial implementation choice). On reload or network loss, keep displaying the last committed local playlist. Do not persist authentication secrets.
- For URL entries, persist the URL reference, not a fetched cross-origin response. A URL that is unavailable must show an app-owned unavailable-item state and must not corrupt other entries.

## Synchronization and recovery contract

- Assign stable application IDs to playlist items and monotonically increasing playlist revisions. A committed initial synchronization sends a full snapshot; subsequent add/remove/reorder edits send deltas against the last acknowledged revision.
- Transfer image bytes through TASK-018's bounded transfer API. Persist each incoming item only after all chunks, declared length, and integrity check pass. Apply a playlist revision atomically after every referenced file is present or every URL reference is valid as data. A rejected or interrupted update leaves the previous revision and its assets usable.
- Make update and command handling idempotent by revision/operation ID. Duplicate deliveries do not duplicate items or repeat destructive effects. Reject a delta with a missing base revision and request a full snapshot.
- When the session closes, retain the last committed frame state. After re-pairing/reconnection, exchange committed revisions; apply only a valid delta chain, otherwise send a full snapshot. A stale session cannot commit updates after the replacement session is authenticated.
- Revoke temporary object URLs and release buffers on replacement, deletion, failed transfer, and shutdown. Keep UI and lifecycle effects isolated to this example.

## Resource and failure limits

The following are initial application limits selected for bounded, testable acceptance; they are assumptions, not measurements from the reference application. Keep them named/configurable at the consumer boundary and enforce the tighter InfraZero transfer capability where applicable.

| Limit | Initial value | Required behavior above limit |
|---|---:|---|
| Image file size | 16 MiB per item | Reject before sending; preserve existing playlist |
| Playlist item count | 128 items | Reject the operation that exceeds the limit |
| Aggregate locally stored image bytes | 64 MiB per playlist revision | Reject before commit and retain prior revision |
| URL reference length | 4 KiB | Reject before synchronization |

If browser storage quota is lower, surface an actionable storage error and do not advance the committed revision. Never silently evict an asset referenced by the committed playlist. Limit changes require updating the boundary tests and this table.

## Acceptance evidence for TASK-019

The consumer-owned tests and independent-context browser run must demonstrate:

1. A paired administrator connects to a frame; an unpaired peer and invalid authentication cannot control it.
2. File and HTTPS URL inputs appear in order; add/remove/reorder operations converge through initial snapshot and incremental deltas.
3. A file exactly at the configured per-item limit succeeds; one byte above, aggregate overflow, item-count overflow, and URL-length overflow are rejected without replacing the prior committed revision.
4. Truncated/corrupt transfer, malformed message, unsupported image type, duplicate revision, missing-base delta, and storage quota failure do not corrupt the last committed frame state.
5. Automatic advancement and next/previous commands select the expected item; reload and disconnect preserve local assets and the last committed playlist.
6. Reconnection restores the latest valid state without duplicate entries; a replaced/stale session cannot commit a late update.
7. Disconnect, reconnect, and cleanup release subscriptions, timers, temporary URLs, buffers, and peer resources.
8. The example builds as a static browser application and passes its lint, unit, and browser integration checks. Record browser versions and separate these checks from real cross-network/device claims.

TASK-019 depends on TASK-015, TASK-018, the secure identity/lifecycle capabilities, and the accepted independent-source route. It records the current implementation and browser evidence; the specification itself does not claim cross-network, second-device, browser-quota or release acceptance.
