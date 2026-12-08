---
id: TASK-042
title: Recover photo-frame state after reconnect
priority: high
created: 2026-11-28
depends_on: [TASK-039, TASK-040, TASK-041]
labels: [P3, E3.1, consumer, recovery]
---

# Goal

Restore the latest committed photo-frame revision after disconnect or reload without accepting stale-session updates or duplicating playlist entries.

# Context

Follow the [recovery contract](../../docs/specs/photo-frame-workload.md). Use InfraZero identity, RPC/events and lifecycle APIs; application reconciliation remains in the example.

# Scope

- Retain the last committed playlist/assets after disconnect and reload; re-pair through a new invitation and compare committed revisions.
- Apply only a valid delta chain; request or apply a full snapshot when histories diverge or a base revision is missing.
- Make command/update operation IDs idempotent. Prevent a superseded authenticated session from committing a late transfer or update.
- Release subscriptions, timers, object URLs, buffers and peer resources on replacement, disconnect and shutdown.
- Add deterministic tests for duplicate recovery, missing-base fallback, stale-session rejection, disconnect cleanup and reload restore.

# Acceptance Criteria

- [x] Reload/reconnect restores the latest valid committed frame state without duplicate entries.
- [x] Divergent revisions recover through a full snapshot, and stale sessions cannot commit after replacement.
- [x] Disconnect and shutdown clean app-owned timers, subscriptions, object URLs and transfer buffers.
- [x] Recovery policy remains application-owned and has deterministic tests.

# Implementation Notes

Do not claim remote persistence from local storage. The admin remains the editable source; the frame retains only its last committed display state. Revisions are compared on re-pair. Because the frame does not retain a full delta history, a peer ahead of the stored revision triggers a full-snapshot request; a peer behind is reported so the admin can reconcile from the committed frame state without overwriting it silently.

`recovery.js` keeps this policy in the consumer. It restores the IndexedDB playlist including the bounded recent-operation fingerprints, handles duplicate and missing-base deltas, and commits state only after persistence succeeds. `createFrameSessionGate` aborts the outgoing session's IndexedDB transaction on replacement and releases registered subscriptions, timers, object URLs, buffers and peer resources. `recovery-check.html` is a local browser harness for reload restoration and missing-base fallback.

# Implementation Notes

- Added `examples/remote-frame/recovery.js`, declaration file, and static `recovery-check.html` browser harness.
- Persisted bounded recent operation fingerprints with the playlist revision, so a replayed operation remains idempotent after reload.
- Added an optional abort signal to the consumer IndexedDB commit function. Session replacement aborts the old transaction before it can replace committed state.
- Added deterministic tests for reload restoration, duplicate operation replay, revision comparison, missing-base fallback, full snapshot application, stale-session cancellation and resource cleanup.
- Updated the existing binary replay test to await verified delivery and the duplicate-transfer error directly. Its prior single-tick wait could race the asynchronous SHA-256 completion under full-suite load.

# Validation

- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm format` — passed.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` — passed: formatting, lint, typecheck, TypeScript build, 15 Vitest files / 97 tests.
- Local static browser harness on Chrome 156: committed revision 1, reloaded the page, observed revision 1 restored from IndexedDB, and observed `snapshot-required` for a missing-base delta. Localhost only; no WebRTC reconnect, cross-network or second-device check.
- mise emitted a permission warning while attempting to write a global remote-version cache under `~/Library/Caches/mise`; pinned tools resolved and checks completed.

# Acceptance Evidence

- [x] Reload restores the latest valid committed local playlist without duplicate entries; a re-paired peer's revision is compared against the stored revision.
- [x] Missing-base and divergent revisions request a full snapshot; stale sessions cannot commit after replacement.
- [x] Disconnect/replacement cleanup is deterministic for app-owned subscriptions, timers, object URLs, byte buffers and peers.
- [x] Recovery policy remains in the example consumer and has deterministic tests.

