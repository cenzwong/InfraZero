import type { SignalingChannel, SignalMessage } from "./connectivity.js";
import type { Unsubscribe } from "./transport.js";

const MAX_SIGNAL_BYTES = 64 * 1024;
const MAX_BUFFERED_BYTES = 1024 * 1024;
const MAX_SUBSCRIBERS = 32;

/** The subset of a PeerJS 1.5.5 raw DataConnection used for signaling. */
export interface PeerJSRawConnection {
  readonly peer: string;
  readonly open: boolean;
  readonly serialization: string;
  /** PeerJS raw connections expose this at runtime, although the base type omits it. */
  readonly bufferSize?: number;
  readonly dataChannel: RTCDataChannel;
  on(event: "data", listener: (data: unknown) => void): unknown;
  off(event: "data", listener: (data: unknown) => void): unknown;
  send(data: Uint8Array): void | Promise<void>;
}

export interface PeerJSSignalingChannel extends SignalingChannel {
  /** Remove this adapter's listener; the caller still owns the PeerJS connection. */
  close(): void;
}

/**
 * Adapt an already-open, reliable, raw PeerJS data connection to untrusted
 * signaling. This does not authenticate peers or own the PeerJS connection.
 */
export function createPeerJSSignalingChannel(
  connection: PeerJSRawConnection,
): PeerJSSignalingChannel {
  if (
    !connection.open ||
    connection.serialization !== "raw" ||
    typeof connection.bufferSize !== "number" ||
    !connection.dataChannel ||
    !connection.dataChannel.ordered ||
    connection.dataChannel.maxRetransmits !== null ||
    connection.dataChannel.maxPacketLifeTime !== null ||
    typeof connection.peer !== "string" ||
    connection.peer.length === 0
  )
    throw new TypeError("An open reliable raw PeerJS connection is required");

  const handlers = new Set<(message: SignalMessage) => void>();
  let closed = false;
  let pendingBytes = 0;
  const receive = (data: unknown) => {
    if (closed) return;
    const bytes =
      data instanceof ArrayBuffer
        ? new Uint8Array(data)
        : ArrayBuffer.isView(data)
          ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
          : undefined;
    if (!bytes || bytes.byteLength > MAX_SIGNAL_BYTES) return;
    for (const handler of [...handlers]) {
      try {
        handler({ peerId: connection.peer, data: bytes.slice() });
      } catch {
        /* Caller callbacks are isolated. */
      }
    }
  };
  connection.on("data", receive);
  return {
    async send(message, signal) {
      if (
        closed ||
        signal?.aborted ||
        !connection.open ||
        message.peerId !== connection.peer
      )
        throw new Error("PeerJS signaling unavailable");
      if (
        !(message.data instanceof Uint8Array) ||
        message.data.byteLength > MAX_SIGNAL_BYTES
      )
        throw new Error("Invalid signaling message");
      if (
        connection.dataChannel?.readyState !== "open" ||
        connection.bufferSize !== 0 ||
        connection.dataChannel.bufferedAmount +
          pendingBytes +
          message.data.byteLength >
          MAX_BUFFERED_BYTES
      )
        throw new Error("PeerJS signaling capacity exhausted");
      const snapshot = message.data.slice();
      pendingBytes += snapshot.byteLength;
      try {
        await connection.send(snapshot);
        if (!connection.open || connection.bufferSize !== 0)
          throw new Error("PeerJS signaling unavailable");
      } catch {
        throw new Error("PeerJS signaling unavailable");
      } finally {
        pendingBytes -= snapshot.byteLength;
      }
    },
    onMessage(handler): Unsubscribe {
      if (closed) throw new Error("PeerJS signaling unavailable");
      if (typeof handler !== "function" || handlers.size >= MAX_SUBSCRIBERS)
        throw new Error("Invalid signaling subscriber");
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
    close() {
      if (closed) return;
      closed = true;
      handlers.clear();
      connection.off("data", receive);
    },
  };
}
