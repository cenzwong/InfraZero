---
id: TASK-018
title: Implement bounded binary transfer primitives
priority: high
created: 2026-11-27
depends_on: [TASK-005, TASK-011, TASK-032]
labels: [P3, E3.2, transfer, security]
---

# Goal

Provide an application-neutral way to transfer bounded binary assets with progress and integrity verification over supported browser transports.

# Context

w3dding-frame currently sends playlist file ArrayBuffers directly inside PeerJS messages. This is not evidence of transport-safe large-file behavior. Handoff section 18 requires chunking/progress/integrity to be evaluated for the photo-frame workload.

# Scope

- Define transfer metadata, chunk framing, per-transfer and per-chunk bounds, cancellation, progress, ordering, final length and integrity hash.
- Handle disconnect and duplicate/out-of-order chunks without unbounded buffering.
- Keep persistence and application asset policy out of the transfer primitive.

# Acceptance Criteria

- [x] Unit tests cover chunk ordering, corruption, duplicates, truncation, size limits, cancellation and cleanup.
- [x] Integration test transfers a representative asset over in-process and the direct WebRTC path from TASK-032 with matching digest.
- [x] Limits and memory behavior are documented; no implicit unlimited file send exists.
- [x] API remains independent of image/playlist semantics.

# Implementation Notes

Do not add an object storage module as part of this task. The API accepts bounded `Uint8Array` data; it does not depend on image or playlist types and does not create a package boundary.

# Validation

## Implementation Notes

Added `createBinaryTransferPeer` as a root-library API in `src/transfer.ts`. It transmits an owned source snapshot as strictly ordered chunks with a declared length and SHA-256 digest over a dedicated ordered connection. It enforces configurable and hard ceilings for per-transfer size, chunk size, concurrent sends/receives, outgoing snapshots, aggregate receive buffers, incomplete receive time and completed-ID retention. It supports progress, `AbortSignal`, best-effort remote cancellation, timeout cleanup and one transfer consumer. Empty payloads are accepted. Resume, streaming sources, durable deduplication and receiver commit acknowledgements are deliberately outside this first implementation.

## Validation Evidence

- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm format` — passed.
- `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` — passed: formatting, lint, typecheck, 9 Vitest files / 74 tests and TypeScript build.
- `tests/transfer.test.ts` covers an in-process representative binary transfer, empty/exact-limit payloads, aggregate receive/send limits, corruption, a dropped chunk/truncation, out-of-order frames, completed-ID replay, caller cancellation, incomplete-receive timeout, listener cleanup and invalid options.
- `tests/browser/transfer.html` — passed in Google Chrome Canary `159.0.0.0` on 2026-11-28. The local two-peer WebRTC harness used `iceServers: []` and in-page SDP exchange without external signaling; it transferred 262,181 bytes in 16,384-byte chunks and verified equal sender/receiver SHA-256 `dc9892c62fd7e410b698d4e73984e024f7774e163ae4842295e49a822f154611`.
- The same shared contract passed using the deterministic in-process transport. The browser evidence is same-host local evidence only; no cross-network, other-browser, device, production-memory or remote-persistence claim is made.

The code runs on the `.mise.toml` Node.js/pnpm toolchain. mise reported a warning that it could not write a user-level resolver cache outside the workspace; configured package commands and checks completed successfully. The complete API bounds and evidence boundary are in [TRANSFER.md](../../docs/architecture/TRANSFER.md).
