---
id: TASK-041
title: Transfer and persist bounded photo assets
priority: high
created: 2026-11-28
depends_on: [TASK-018, TASK-040]
labels: [P3, E3.2, consumer, transfer, persistence]
---

# Goal

Transfer selected image files through InfraZero's bounded transfer API and commit complete frame revisions to browser-managed storage atomically.

# Context

Follow [the consumer contract](../../docs/specs/photo-frame-workload.md) and [bounded transfer contract](../../docs/architecture/TRANSFER.md). App persistence and MIME policy remain consumer-owned.

# Scope

- Accept JPEG/PNG/WebP/GIF file inputs and HTTPS URL references; enforce 16 MiB per-file and 64 MiB stored-image limits before transfer or commit.
- Send binary files using `createBinaryTransferPeer`; validate received size, declared metadata, transfer digest and supported media type before storing.
- Store image bytes and the playlist revision in IndexedDB; commit a revision only after every referenced local file is present, preserving the previous revision on transfer, validation, quota or transaction failure.
- Persist URL references only; do not fetch or persist cross-origin response bytes.
- Add storage/transfer tests for exact limit, one byte over, aggregate overflow, corrupt/truncated transfer, unsupported type, quota failure and rollback.

# Acceptance Criteria

- [x] A valid bounded image transfer is persisted and referenced by the committed playlist revision.
- [x] Rejected/incomplete transfers and failed storage commits preserve the prior revision and assets.
- [x] URL entries persist as references only and image-size/media-type limits have deterministic tests.
- [x] No image-specific API is added to InfraZero.

# Implementation Notes

The example-owned `asset-store.js` wrapper constructs InfraZero's generic `createBinaryTransferPeer` with a 16 MiB transfer cap. Its capability check, image sniffing, IndexedDB layout, URL-reference behavior and aggregate-size policy remain in the consumer. Store commits verify every referenced asset, write assets and playlist revision in one transaction, and remove assets no longer referenced by the previous committed revision. No object URLs are created by this module. Consumer callers own any display URLs and must revoke them when replacing or deleting displayed assets. Transfer close releases the generic peer's active buffers; application code must discard received byte references after persistence when no longer needed.

The deterministic IndexedDB fake exercises transaction rollback and quota failure. An actual browser quota boundary was not measured, so a real browser's available storage quota remains environment-specific; the app receives a `storage-failed` error and must retain its previous committed revision.

## Implementation Notes

- Added `examples/remote-frame/asset-store.js` and its declaration file; this is consumer-only and adds no InfraZero export or image-specific API.
- Added deterministic tests for exact 16 MiB and one byte over, unsupported image data, corrupted digest, a real in-process bounded transfer committed to IndexedDB, URL-only storage, quota rollback, and aggregate overflow above 64 MiB.
- Fixed the package check order so the browser consumer's `dist/index.js` dependency is built before Vitest imports the example module from a clean checkout.

## Validation

- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm format` — passed; formatted 48 files.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` — passed: formatting, lint, typecheck, TypeScript build, 14 Vitest files / 93 tests.
- mise emitted a permission warning while attempting to write one global remote-version cache file under `~/Library/Caches/mise`; pinned Node.js 26.13.1 and pnpm 12.23.0 still resolved and all project checks completed.
- Transfer/storage acceptance used the in-process InfraZero transport and deterministic IndexedDB fake. No real browser IndexedDB quota test or browser-context asset transfer was run. There is no external signaling, STUN/TURN, cross-network, or device evidence in this task.

## Acceptance Evidence

- [x] A valid bounded image transfer is persisted and referenced by the committed playlist revision.
- [x] Rejected/corrupt asset data and a failed quota commit preserve the previous revision and assets; incomplete transfer behavior remains covered by the generic transfer suite.
- [x] URL entries persist as references only; exact and over-limit image sizes, unsupported media, and aggregate overflow have deterministic tests.
- [x] No image-specific API is added to InfraZero; the consumer module imports only the generic transfer API.

# Validation

Run mise-managed consumer and repository checks plus deterministic storage/transfer checks. Record exact commands and outcomes.
