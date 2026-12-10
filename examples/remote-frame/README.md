# Remote Frame command slice

This independently authored static consumer demonstrates a paired admin and frame role using authenticated InfraZero.js RPC. It uses three text cards to verify `frame.next` and `frame.previous` commands and returns the selected card as a correlated acknowledgement. An admin-only clear command demonstrates capability rejection.

## Run

From the repository root:

```sh
mise install
mise exec -- pnpm install --frozen-lockfile
mise exec -- pnpm build
python3 -m http.server 4173 --bind 127.0.0.1
```

Open `http://127.0.0.1:4173/examples/remote-frame/?role=admin` and `http://127.0.0.1:4173/examples/remote-frame/?role=frame` in two independent browser contexts. The admin creates separate five-minute invitations for `frame.control` and `frame.asset.transfer`; paste both into the frame context. The admin prepares an offer with separate ordered control and asset data channels, then the contexts manually exchange local SDP. Add HTTPS URLs or local JPEG/PNG/WebP/GIF files (16 MiB maximum), reorder or remove playlist entries, and use next/previous. The frame applies deltas and image bytes atomically, stores the current revision and local images in IndexedDB, advances every 15 seconds while visible, and restores its committed state after reload.

The example uses direct WebRTC with `iceServers: []`. It provides no signaling service, STUN/TURN, public discovery, NAT traversal guarantee or Internet reachability. It starts no Node service. The local Python HTTP server only serves static files. Source behavior is based on the accepted [photo-frame workload contract](../../docs/specs/photo-frame-workload.md); no donor implementation, text, CSS or assets are copied.

The application-owned `playlist.js` module defines stable item IDs, monotonic revisions, snapshots, add/remove/reorder deltas and a bounded operation replay window. It enforces 128 items and 4 KiB HTTPS URL references without adding photo-specific concepts to InfraZero.js. `asset-store.js` applies 16 MiB per-file and 64 MiB aggregate limits. Recovery and cleanup stay in the consumer. Deterministic regressions are in `tests/remote-frame.test.ts`, `tests/remote-playlist.test.ts`, `tests/remote-assets.test.ts` and `tests/remote-recovery.test.ts`; generic malformed transfer framing remains covered by `tests/transfer.test.ts`.

The consumer-owned `asset-store.js` module combines InfraZero.js's generic bounded binary transfer with image validation and atomic IndexedDB playlist/asset commits. URL items store references only. `recovery.js` restores committed playlist state, compares revisions, asks for a full snapshot when the base is missing, aborts commits from replaced sessions, and tracks app-owned cleanup. Deterministic coverage is in `tests/remote-assets.test.ts` and `tests/remote-recovery.test.ts`.

To exercise real browser IndexedDB reload and missing-base behavior, open `recovery-check.html` from the same local static server. Commit a revision, reload, and confirm the stored revision returns. The check is local browser evidence; it does not simulate a WebRTC reconnect or test quota limits across browsers.

The static browser example uses direct WebRTC with `iceServers: []`, no signaling service and no backend. Local two-context evidence does not establish Internet reachability, cross-network support, browser quota behavior, or another-device compatibility. The donor repository remains read-only behavior evidence; all consumer code in this directory is independently authored.
