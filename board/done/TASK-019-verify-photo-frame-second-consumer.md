---
id: TASK-019
title: Verify the photo-frame workload as the second consumer
priority: high
created: 2026-11-27
depends_on: [TASK-002, TASK-031, TASK-039, TASK-040, TASK-041, TASK-042]
labels: [P3, E3.1, w3dding-frame, integration]
---

# Goal

Demonstrate that InfraZero supports a non-database consumer by running the photo-frame peer workflow through its public library API.

# Context

TASK-002 pins the reference as behavioral evidence. TASK-031 selects an independently authored browser consumer because the donor repository has no declared license. The accepted behavior and provenance contract is [photo-frame-workload.md](../../docs/specs/photo-frame-workload.md). Do not migrate or copy donor source, CSS, text or assets.

# Scope

- Complete the independently authored static browser consumer from the approved behavior specification.
- Connect admin and frame roles through the authenticated InfraZero invitation/pairing and WebRTC APIs.
- Integrate revisioned playlist operations, bounded image transfer, IndexedDB persistence and reconnect recovery.
- Preserve source provenance for every consumer file and asset; use no donor code, CSS, text or image assets.
- Define app-owned payload validation and state handling; use bounded transfer for files and URL references as appropriate.
- Add consumer regressions; generalize shared APIs only when the second app demonstrates a concrete need.

# Acceptance Criteria

- [x] Admin and frame connect through InfraZero and execute the playlist update workflow.
- [x] File transfer uses bounded framing/integrity; invalid/oversized payloads are rejected.
- [x] App-specific behavior remains in the consumer and no PocketDB dependency is introduced.
- [x] Consumer tests cover connect, update, disconnect/reconnect and malformed transfer cases.
- [x] The independent implementation route is recorded and the accepted behavior specification and code provenance boundary are followed.

# Implementation Notes

Keep photo-frame policies and UI in `examples/remote-frame/`; add generic InfraZero APIs only when a concrete second-consumer need is demonstrated. TASK-039–042 supply the command, playlist, asset and recovery foundations. Control RPC and image bytes use separate ordered WebRTC channels, each authenticated with a capability-scoped invitation so the bounded binary parser does not share an RPC stream and each session is bound to its exact transport. All consumer files and browser UI were authored independently from the accepted workload specification; the donor checkout was not modified or imported.

## Implementation record

- Replaced the static text-card demo with an admin image playlist UI and frame display. Admin supports local image upload, HTTPS URL references, add/remove/reorder, next/previous and full-snapshot fallback.
- Added authenticated control and image-transfer invitations and separate data channels. Frame commits image bytes and playlist revisions atomically, restores stored state after reload, renders local images through temporary object URLs, advances every 15 seconds while visible, and releases resources on disconnect or page shutdown.
- Added test evidence in `tests/remote-playlist.test.ts`, `tests/remote-assets.test.ts`, `tests/remote-recovery.test.ts`, `tests/remote-frame.test.ts` and the generic malformed-transfer cases in `tests/transfer.test.ts`.
- Serialized admin playlist mutations so rapid updates cannot reuse the same base revision.
- No PocketDB import/dependency was added. No donor source, CSS, text, or assets were copied. No external server or signaling service is required.

# Validation

`MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm format` — passed. `MISE_STATE_DIR=/private/tmp/infrazero-mise-state mise exec -- pnpm check` — passed formatting, lint, typecheck, TypeScript build and 15 Vitest files / 97 tests. `git diff --check` — passed.

Two-context browser evidence was recorded in Chrome 156 on one host, using manual SDP, `iceServers: []`, and local static HTTP. It exercised separate scoped invitations and channels, valid PNG transfer and display, HTTPS URL add, playlist reorder/remove, next/previous, unauthorized admin rejection, peer close, reload/re-pair and restored local state at revision 5. A separate visible-frame run confirmed automatic advancement after 15 seconds at revision 7. Malformed/truncated transfer and quota rejection are deterministic test evidence, not live UI checks. No cross-network, second-device, browser-specific quota or production signaling evidence was collected.
