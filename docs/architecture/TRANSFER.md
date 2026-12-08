# Bounded binary transfer

**Status:** implemented as a browser-safe root-library primitive; direct WebRTC evidence is limited to the local same-host Chrome Canary run recorded in TASK-018.

## API boundary

`createBinaryTransferPeer(connection, options)` adds a bounded transfer protocol to one ordered `TransportConnection`. A sender calls `send(Uint8Array, { signal, onProgress })`. A receiver registers one active `onTransfer` callback and receives an owned byte array only after the declared byte length and SHA-256 digest match. `onError` reports malformed, rejected, timed-out or corrupt transfers. Call `close()` or close the transport to release listeners, timers, outgoing snapshots and partial receive buffers.

Use a dedicated transport connection for binary transfer. Its private `IZT` frame prefix reserves transfer messages; it does not multiplex arbitrary application byte frames or RPC. Authentication, peer selection, transfer authorization, durable storage, application retries, and atomic application state updates remain caller responsibilities. This module does not make the bare transport authenticated.

## Bounds and behavior

| Bound | Default | Hard maximum |
|---|---:|---:|
| Bytes per transfer | 16 MiB | 64 MiB |
| Chunk payload | 32 KiB, lowered to fit the transport frame | Transport frame minus framing overhead |
| Concurrent transfers per peer and direction | 2 | 8 |
| Aggregate outgoing snapshots | 32 MiB | 64 MiB |
| Aggregate partial receive buffers | 32 MiB | 64 MiB |
| Incomplete receive deadline | 30 seconds | 5 minutes |
| Recently completed IDs retained | 256 | 4,096 |

Each send takes one bounded snapshot and submits chunks sequentially, so the transport queue does not accumulate an unbounded chunk list. The receiver allocates the declared size only after validating it against the per-transfer, concurrency and aggregate receive limits. SHA-256 verification uses Web Crypto after the complete bounded payload is received. Peak memory includes a temporary copy during digest calculation; this is bounded by the same configured transfer size. Consumer applications must choose limits appropriate for their own memory budget.

Chunks must arrive in increasing index order with their expected exact length. Duplicate IDs in the active or retained-completed window are rejected. A final end frame is required; a short transfer, corrupt digest, out-of-order/duplicate chunk, cancellation, timeout or disconnect does not call the receiver. Partial receive buffers expire and are discarded. Cancellation is best effort across the transport. Completed-ID replay protection is bounded and is not a durable deduplication guarantee.

`send()` resolves when every frame, including the end marker, has been accepted locally by the transport. It does not wait for the receiver's integrity result or application persistence acknowledgement. Do not treat its receipt as remote commit confirmation, and do not automatically retry application mutations without an application-owned idempotency protocol. Resume, persistent deduplication, content-addressed storage, streaming sources and application acknowledgements are not implemented.

## Verification boundary

TASK-018's unit suite covers ordered multi-chunk transfer, empty and exact-boundary payloads, aggregate/per-transfer limits, corruption, missing and out-of-order chunks, replay, cancellation, incomplete-transfer timeout and cleanup. The shared binary-transfer contract passed over the in-process pair and over a local same-host browser WebRTC pair in Google Chrome Canary 159.0.0.0, with `iceServers: []` and local in-page SDP exchange. The browser check transferred 262,181 bytes in 16,384-byte chunks and matched SHA-256 `dc9892c62fd7e410b698d4e73984e024f7774e163ae4842295e49a822f154611`. This is not evidence of cross-network reachability, another browser version, or production memory performance.
