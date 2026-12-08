import {
  DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES,
  type TransportConnection,
  type Unsubscribe,
} from "./transport.js";
import {
  isAuthenticatedPeerSessionForConnection,
  type AuthenticatedPeerSession,
} from "./pairing.js";
import type { ResourceBudgetContext } from "./resource-budget.js";

const MAGIC = new Uint8Array([0x49, 0x5a, 0x54, 0x01]);
const HEADER_BYTES = 21;
const CHUNK_PREFIX_BYTES = HEADER_BYTES + 4;
const START = 1;
const CHUNK = 2;
const END = 3;
const CANCEL = 4;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

export const DEFAULT_TRANSFER_MAX_BYTES = 16 * 1024 * 1024;
export const DEFAULT_TRANSFER_CHUNK_BYTES = 32 * 1024;
export const DEFAULT_TRANSFER_MAX_ACTIVE = 2;
export const DEFAULT_TRANSFER_MAX_BUFFERED_SEND_BYTES = 32 * 1024 * 1024;
export const DEFAULT_TRANSFER_MAX_BUFFERED_BYTES = 32 * 1024 * 1024;
export const DEFAULT_TRANSFER_MAX_COMPLETED_IDS = 256;
export const DEFAULT_TRANSFER_RECEIVE_TIMEOUT_MS = 30_000;
export const TRANSFER_HARD_MAX_BYTES = 64 * 1024 * 1024;
export const TRANSFER_HARD_MAX_ACTIVE = 8;
export const TRANSFER_HARD_MAX_COMPLETED_IDS = 4096;
export const TRANSFER_HARD_MAX_RECEIVE_TIMEOUT_MS = 300_000;

export type BinaryTransferErrorCode =
  | "invalid-frame"
  | "transfer-too-large"
  | "too-many-transfers"
  | "resource-exhausted"
  | "not-authorized"
  | "receive-buffer-full"
  | "send-buffer-full"
  | "out-of-order-chunk"
  | "length-mismatch"
  | "integrity-mismatch"
  | "duplicate-transfer"
  | "cancelled"
  | "receive-timeout"
  | "closed"
  | "not-connected"
  | "send-failed";

export class BinaryTransferError extends Error {
  constructor(
    readonly code: BinaryTransferErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "BinaryTransferError";
  }
}

export interface BinaryTransferProgress {
  readonly transferId: string;
  readonly bytesSent: number;
  readonly totalBytes: number;
}

export interface BinaryTransferReceipt {
  readonly transferId: string;
  readonly size: number;
  readonly sha256: string;
}

export interface ReceivedBinaryTransfer {
  readonly transferId: string;
  readonly bytes: Uint8Array;
  readonly size: number;
  readonly sha256: string;
}

export interface BinaryTransferPeerOptions {
  readonly maxTransferBytes?: number;
  readonly chunkBytes?: number;
  readonly maxActiveTransfers?: number;
  readonly maxBufferedSendBytes?: number;
  readonly maxBufferedReceiveBytes?: number;
  readonly maxCompletedTransferIds?: number;
  readonly receiveTimeoutMs?: number;
  /** Optional shared local budget; requires the authenticated session for this connection. */
  readonly resourceBudget?: ResourceBudgetContext;
  readonly session?: AuthenticatedPeerSession;
}

export interface BinaryTransferSendOptions {
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: BinaryTransferProgress) => void;
}

export interface BinaryTransferPeer {
  /** Send one bounded snapshot as ordered chunks. Resolution means all frames were locally accepted. */
  send(
    bytes: Uint8Array,
    options?: BinaryTransferSendOptions,
  ): Promise<BinaryTransferReceipt>;
  /** Receive complete transfers only after declared length and SHA-256 pass. */
  onTransfer(handler: (transfer: ReceivedBinaryTransfer) => void): Unsubscribe;
  /** Observe rejected or malformed transfer frames without exposing their contents. */
  onError(handler: (error: BinaryTransferError) => void): Unsubscribe;
  /** Release subscriptions and all active send/receive state. */
  close(): void;
}

interface IncomingTransfer {
  readonly id: string;
  readonly size: number;
  readonly chunkBytes: number;
  readonly chunkCount: number;
  readonly sha256: string;
  readonly bytes: Uint8Array;
  readonly timer: ReturnType<typeof setTimeout>;
  readonly releaseBudget?: () => void;
  receivedBytes: number;
  receivedChunks: number;
}

interface TransferOptions {
  readonly maxTransferBytes: number;
  readonly chunkBytes: number;
  readonly maxActiveTransfers: number;
  readonly maxBufferedSendBytes: number;
  readonly maxBufferedReceiveBytes: number;
  readonly maxCompletedTransferIds: number;
  readonly receiveTimeoutMs: number;
  readonly maxMessageBytes: number;
}

/**
 * A bounded binary-transfer protocol for one dedicated ordered transport.
 * Callers own authentication, peer selection, application persistence and retries.
 */
export function createBinaryTransferPeer(
  connection: TransportConnection,
  options: BinaryTransferPeerOptions = {},
): BinaryTransferPeer {
  if (
    options.resourceBudget &&
    (!options.session ||
      !isAuthenticatedPeerSessionForConnection(options.session, connection))
  ) {
    throw new TypeError(
      "A runtime resource budget requires a pairing session bound to this connection",
    );
  }
  const resolved = resolveOptions(connection, options);
  const incoming = new Map<string, IncomingTransfer>();
  const outgoing = new Map<
    string,
    { controller: AbortController; releaseBudget?: () => void }
  >();
  const completed = new Set<string>();
  const handlers = new Set<(transfer: ReceivedBinaryTransfer) => void>();
  const errorHandlers = new Set<(error: BinaryTransferError) => void>();
  let bufferedReceiveBytes = 0;
  let bufferedSendBytes = 0;
  let closed = false;

  const report = (error: BinaryTransferError): void => {
    for (const handler of [...errorHandlers]) {
      try {
        handler(error);
      } catch {
        // Observer exceptions do not escape the transport notification.
      }
    }
  };

  const rememberCompleted = (id: string): void => {
    completed.delete(id);
    completed.add(id);
    while (completed.size > resolved.maxCompletedTransferIds) {
      const oldest = completed.values().next().value as string | undefined;
      if (oldest === undefined) break;
      completed.delete(oldest);
    }
  };

  const releaseIncoming = (id: string): IncomingTransfer | undefined => {
    const transfer = incoming.get(id);
    if (!transfer) return undefined;
    incoming.delete(id);
    clearTimeout(transfer.timer);
    bufferedReceiveBytes -= transfer.size;
    transfer.releaseBudget?.();
    return transfer;
  };

  const handleFrame = (frame: Uint8Array): void => {
    if (closed) return;
    if (options.resourceBudget && options.session?.state !== "authorized") {
      close();
      return;
    }
    if (!hasMagic(frame)) return;
    if (frame.byteLength < HEADER_BYTES) {
      report(
        new BinaryTransferError(
          "invalid-frame",
          "Transfer frame is truncated.",
        ),
      );
      return;
    }

    const type = frame[4];
    const id = bytesToHex(frame.subarray(5, HEADER_BYTES));
    if (completed.has(id)) {
      if (type === START) {
        report(
          new BinaryTransferError(
            "duplicate-transfer",
            "Transfer ID was already completed.",
          ),
        );
      }
      return;
    }

    if (type === START) {
      beginIncoming(id, frame.subarray(HEADER_BYTES));
      return;
    }
    if (type === CANCEL) {
      if (frame.byteLength !== HEADER_BYTES) {
        report(
          new BinaryTransferError(
            "invalid-frame",
            "Transfer cancel frame contains unexpected data.",
          ),
        );
        return;
      }
      releaseIncoming(id);
      outgoing.get(id)?.controller.abort();
      return;
    }

    const transfer = incoming.get(id);
    if (!transfer) {
      report(
        new BinaryTransferError(
          "invalid-frame",
          "Transfer frame has no active start.",
        ),
      );
      return;
    }
    if (type === CHUNK) {
      receiveChunk(transfer, frame);
      return;
    }
    if (type === END) {
      if (frame.byteLength !== HEADER_BYTES) {
        releaseIncoming(id);
        report(
          new BinaryTransferError(
            "invalid-frame",
            "Transfer end frame contains unexpected data.",
          ),
        );
        void sendControl(CANCEL, id).catch(() => {});
        return;
      }
      void finishIncoming(transfer);
      return;
    }

    releaseIncoming(id);
    report(
      new BinaryTransferError(
        "invalid-frame",
        "Transfer frame type is unknown.",
      ),
    );
  };

  const beginIncoming = (id: string, payload: Uint8Array): void => {
    if (incoming.has(id) || completed.has(id)) {
      report(
        new BinaryTransferError(
          "duplicate-transfer",
          "Transfer ID is already in use.",
        ),
      );
      return;
    }
    let manifest: unknown;
    try {
      manifest = JSON.parse(decoder.decode(payload));
    } catch {
      report(
        new BinaryTransferError(
          "invalid-frame",
          "Transfer manifest is malformed.",
        ),
      );
      void sendControl(CANCEL, id).catch(() => {});
      return;
    }
    if (!isManifest(manifest)) {
      report(
        new BinaryTransferError(
          "invalid-frame",
          "Transfer manifest fields are invalid.",
        ),
      );
      void sendControl(CANCEL, id).catch(() => {});
      return;
    }
    if (manifest.size > resolved.maxTransferBytes) {
      report(
        new BinaryTransferError(
          "transfer-too-large",
          "Declared transfer exceeds the configured limit.",
        ),
      );
      void sendControl(CANCEL, id).catch(() => {});
      return;
    }
    if (
      manifest.chunkBytes > resolved.chunkBytes ||
      manifest.chunkBytes > resolved.maxMessageBytes - CHUNK_PREFIX_BYTES
    ) {
      report(
        new BinaryTransferError(
          "invalid-frame",
          "Declared chunk size exceeds the configured frame limit.",
        ),
      );
      void sendControl(CANCEL, id).catch(() => {});
      return;
    }
    const expectedChunks = Math.ceil(manifest.size / manifest.chunkBytes);
    if (manifest.chunkCount !== expectedChunks) {
      report(
        new BinaryTransferError(
          "invalid-frame",
          "Declared chunk count does not match transfer length.",
        ),
      );
      void sendControl(CANCEL, id).catch(() => {});
      return;
    }
    if (incoming.size >= resolved.maxActiveTransfers) {
      report(
        new BinaryTransferError(
          "too-many-transfers",
          "Active transfer limit reached.",
        ),
      );
      void sendControl(CANCEL, id).catch(() => {});
      return;
    }
    if (
      bufferedReceiveBytes + manifest.size >
      resolved.maxBufferedReceiveBytes
    ) {
      report(
        new BinaryTransferError(
          "receive-buffer-full",
          "Aggregate receive buffer limit reached.",
        ),
      );
      void sendControl(CANCEL, id).catch(() => {});
      return;
    }

    let releaseBudget: (() => void) | undefined;
    try {
      releaseBudget = options.resourceBudget?.acquireTransfer(
        options.session?.remoteIdentityFingerprint ?? "",
        manifest.size,
        "receive",
      );
    } catch {
      report(
        new BinaryTransferError(
          "resource-exhausted",
          "Runtime resource budget is exhausted.",
        ),
      );
      void sendControl(CANCEL, id).catch(() => {});
      return;
    }

    let transfer: IncomingTransfer;
    try {
      transfer = {
        id,
        size: manifest.size,
        chunkBytes: manifest.chunkBytes,
        chunkCount: manifest.chunkCount,
        sha256: manifest.sha256,
        bytes: new Uint8Array(manifest.size),
        receivedBytes: 0,
        receivedChunks: 0,
        ...(releaseBudget ? { releaseBudget } : {}),
        timer: setTimeout(() => {
          if (incoming.get(id) !== transfer) return;
          releaseIncoming(id);
          report(
            new BinaryTransferError(
              "receive-timeout",
              "Transfer did not finish before the receive deadline.",
            ),
          );
          void sendControl(CANCEL, id).catch(() => {});
        }, resolved.receiveTimeoutMs),
      };
    } catch {
      releaseBudget?.();
      report(
        new BinaryTransferError(
          "receive-buffer-full",
          "Could not reserve the transfer buffer.",
        ),
      );
      return;
    }
    incoming.set(id, transfer);
    bufferedReceiveBytes += manifest.size;
  };

  const receiveChunk = (
    transfer: IncomingTransfer,
    frame: Uint8Array,
  ): void => {
    if (frame.byteLength < CHUNK_PREFIX_BYTES) {
      releaseIncoming(transfer.id);
      report(
        new BinaryTransferError(
          "invalid-frame",
          "Transfer chunk is truncated.",
        ),
      );
      return;
    }
    const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
    const index = view.getUint32(HEADER_BYTES, false);
    const expectedLength = Math.min(
      transfer.chunkBytes,
      transfer.size - transfer.receivedBytes,
    );
    const payload = frame.subarray(CHUNK_PREFIX_BYTES);
    if (
      index !== transfer.receivedChunks ||
      payload.byteLength !== expectedLength
    ) {
      releaseIncoming(transfer.id);
      report(
        new BinaryTransferError(
          "out-of-order-chunk",
          "Transfer chunks are duplicate, out of order, or have an invalid length.",
        ),
      );
      void sendControl(CANCEL, transfer.id).catch(() => {});
      return;
    }
    transfer.bytes.set(payload, transfer.receivedBytes);
    transfer.receivedBytes += payload.byteLength;
    transfer.receivedChunks += 1;
  };

  const finishIncoming = async (transfer: IncomingTransfer): Promise<void> => {
    if (incoming.get(transfer.id) !== transfer) return;
    if (
      transfer.receivedBytes !== transfer.size ||
      transfer.receivedChunks !== transfer.chunkCount
    ) {
      releaseIncoming(transfer.id);
      report(
        new BinaryTransferError(
          "length-mismatch",
          "Transfer ended before all declared bytes arrived.",
        ),
      );
      void sendControl(CANCEL, transfer.id).catch(() => {});
      return;
    }
    try {
      const digest = await sha256(transfer.bytes);
      if (closed || incoming.get(transfer.id) !== transfer) return;
      if (digest !== transfer.sha256) {
        releaseIncoming(transfer.id);
        report(
          new BinaryTransferError(
            "integrity-mismatch",
            "Transfer SHA-256 did not match its manifest.",
          ),
        );
        void sendControl(CANCEL, transfer.id).catch(() => {});
        return;
      }
      releaseIncoming(transfer.id);
      rememberCompleted(transfer.id);
      const result: ReceivedBinaryTransfer = {
        transferId: transfer.id,
        bytes: transfer.bytes,
        size: transfer.size,
        sha256: transfer.sha256,
      };
      for (const handler of [...handlers]) {
        try {
          handler(result);
        } catch {
          // Consumer exceptions do not break the transport notification.
        }
      }
    } catch {
      releaseIncoming(transfer.id);
      report(
        new BinaryTransferError(
          "send-failed",
          "Could not verify transfer integrity.",
        ),
      );
    }
  };

  const sendControl = async (type: number, id: string): Promise<void> => {
    await connection.send(makeFrame(type, id, new Uint8Array()));
  };

  const removeMessageListener: Unsubscribe = connection.onMessage(handleFrame);
  const removeStateListener = connection.onStateChange((change) => {
    if (change.state === "disconnected" || change.state === "failed") close();
  });

  const close = (): void => {
    if (closed) return;
    for (const id of [...incoming.keys()]) {
      releaseIncoming(id);
      void sendControl(CANCEL, id).catch(() => {});
    }
    for (const [id, active] of outgoing) {
      active.controller.abort();
      active.releaseBudget?.();
      void sendControl(CANCEL, id).catch(() => {});
    }
    closed = true;
    removeMessageListener();
    removeStateListener();
    incoming.clear();
    bufferedReceiveBytes = 0;
    outgoing.clear();
    handlers.clear();
    errorHandlers.clear();
  };

  return {
    async send(bytes, sendOptions = {}) {
      if (closed)
        throw new BinaryTransferError("closed", "Transfer peer is closed.");
      if (options.resourceBudget && options.session?.state !== "authorized") {
        throw new BinaryTransferError(
          "not-authorized",
          "Authenticated session is not authorized.",
        );
      }
      if (connection.state !== "connected") {
        throw new BinaryTransferError(
          "not-connected",
          "Transport is not connected.",
        );
      }
      if (!(bytes instanceof Uint8Array)) {
        throw new TypeError("bytes must be a Uint8Array");
      }
      if (bytes.byteLength > resolved.maxTransferBytes) {
        throw new BinaryTransferError(
          "transfer-too-large",
          "Transfer exceeds the configured limit.",
        );
      }
      if (outgoing.size >= resolved.maxActiveTransfers) {
        throw new BinaryTransferError(
          "too-many-transfers",
          "Active transfer limit reached.",
        );
      }
      if (
        bufferedSendBytes + bytes.byteLength >
        resolved.maxBufferedSendBytes
      ) {
        throw new BinaryTransferError(
          "send-buffer-full",
          "Aggregate outgoing buffer limit reached.",
        );
      }
      let releaseBudget: (() => void) | undefined;
      try {
        releaseBudget = options.resourceBudget?.acquireTransfer(
          options.session?.remoteIdentityFingerprint ?? "",
          bytes.byteLength,
          "send",
        );
      } catch {
        throw new BinaryTransferError(
          "resource-exhausted",
          "Runtime resource budget is exhausted.",
        );
      }
      if (sendOptions.signal?.aborted) {
        releaseBudget?.();
        throw new BinaryTransferError(
          "cancelled",
          "Transfer was cancelled before it started.",
        );
      }

      let snapshot: Uint8Array;
      let id: string;
      try {
        snapshot = bytes.slice();
        id = createTransferId();
      } catch {
        releaseBudget?.();
        throw new BinaryTransferError(
          "send-failed",
          "Could not prepare the transfer.",
        );
      }
      bufferedSendBytes += snapshot.byteLength;
      const controller = new AbortController();
      const checkTransferState = (): void => {
        if (options.resourceBudget && options.session?.state !== "authorized") {
          controller.abort();
        }
        checkAbort(controller.signal);
      };
      outgoing.set(id, {
        controller,
        ...(releaseBudget ? { releaseBudget } : {}),
      });
      const manifest = {
        size: snapshot.byteLength,
        chunkBytes: resolved.chunkBytes,
        chunkCount: Math.ceil(snapshot.byteLength / resolved.chunkBytes),
        sha256: "",
      };
      const abortFromCaller = () => controller.abort();
      sendOptions.signal?.addEventListener("abort", abortFromCaller, {
        once: true,
      });
      const abortFromConnection = connection.onStateChange((change) => {
        if (change.state === "disconnected" || change.state === "failed")
          controller.abort();
      });

      try {
        manifest.sha256 = await sha256(snapshot);
        const manifestBytes = encoder.encode(JSON.stringify(manifest));
        checkTransferState();
        await connection.send(makeFrame(START, id, manifestBytes));
        let bytesSent = 0;
        for (let index = 0; index < manifest.chunkCount; index += 1) {
          checkTransferState();
          const start = index * resolved.chunkBytes;
          const end = Math.min(
            start + resolved.chunkBytes,
            snapshot.byteLength,
          );
          const chunk = snapshot.subarray(start, end);
          const payload = new Uint8Array(4 + chunk.byteLength);
          new DataView(payload.buffer).setUint32(0, index, false);
          payload.set(chunk, 4);
          await connection.send(makeFrame(CHUNK, id, payload));
          bytesSent = end;
          sendOptions.onProgress?.({
            transferId: id,
            bytesSent,
            totalBytes: snapshot.byteLength,
          });
        }
        checkTransferState();
        await sendControl(END, id);
        checkTransferState();
        return {
          transferId: id,
          size: snapshot.byteLength,
          sha256: manifest.sha256,
        };
      } catch (error) {
        void sendControl(CANCEL, id).catch(() => {});
        if (controller.signal.aborted) {
          throw new BinaryTransferError("cancelled", "Transfer was cancelled.");
        }
        if (error instanceof BinaryTransferError) throw error;
        throw new BinaryTransferError(
          "send-failed",
          "Transport rejected the transfer.",
        );
      } finally {
        outgoing.delete(id);
        bufferedSendBytes -= snapshot.byteLength;
        releaseBudget?.();
        sendOptions.signal?.removeEventListener("abort", abortFromCaller);
        abortFromConnection();
      }
    },
    onTransfer(handler) {
      if (closed)
        throw new BinaryTransferError("closed", "Transfer peer is closed.");
      if (typeof handler !== "function")
        throw new TypeError("handler must be a function");
      if (handlers.size > 0)
        throw new RangeError("only one transfer handler may be active");
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    onError(handler) {
      if (closed)
        throw new BinaryTransferError("closed", "Transfer peer is closed.");
      if (typeof handler !== "function")
        throw new TypeError("handler must be a function");
      errorHandlers.add(handler);
      return () => errorHandlers.delete(handler);
    },
    close,
  };
}

function resolveOptions(
  connection: TransportConnection,
  options: BinaryTransferPeerOptions,
): TransferOptions {
  const maxMessageBytes =
    connection.maxMessageBytes ?? DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES;
  const maxTransferBytes = readInteger(
    options.maxTransferBytes ?? DEFAULT_TRANSFER_MAX_BYTES,
    1,
    TRANSFER_HARD_MAX_BYTES,
    "maxTransferBytes",
  );
  const maxActiveTransfers = readInteger(
    options.maxActiveTransfers ?? DEFAULT_TRANSFER_MAX_ACTIVE,
    1,
    TRANSFER_HARD_MAX_ACTIVE,
    "maxActiveTransfers",
  );
  const maxBufferedSendBytes = readInteger(
    options.maxBufferedSendBytes ?? DEFAULT_TRANSFER_MAX_BUFFERED_SEND_BYTES,
    1,
    TRANSFER_HARD_MAX_BYTES,
    "maxBufferedSendBytes",
  );
  const maxBufferedReceiveBytes = readInteger(
    options.maxBufferedReceiveBytes ?? DEFAULT_TRANSFER_MAX_BUFFERED_BYTES,
    1,
    TRANSFER_HARD_MAX_BYTES,
    "maxBufferedReceiveBytes",
  );
  const maxCompletedTransferIds = readInteger(
    options.maxCompletedTransferIds ?? DEFAULT_TRANSFER_MAX_COMPLETED_IDS,
    1,
    TRANSFER_HARD_MAX_COMPLETED_IDS,
    "maxCompletedTransferIds",
  );
  const receiveTimeoutMs = readInteger(
    options.receiveTimeoutMs ?? DEFAULT_TRANSFER_RECEIVE_TIMEOUT_MS,
    1,
    TRANSFER_HARD_MAX_RECEIVE_TIMEOUT_MS,
    "receiveTimeoutMs",
  );
  const chunkBytes = readInteger(
    options.chunkBytes ??
      Math.min(
        DEFAULT_TRANSFER_CHUNK_BYTES,
        maxMessageBytes - CHUNK_PREFIX_BYTES,
      ),
    1,
    maxMessageBytes - CHUNK_PREFIX_BYTES,
    "chunkBytes",
  );
  if (maxMessageBytes < 256) {
    throw new RangeError(
      "transport maxMessageBytes is too small for transfer framing",
    );
  }
  return {
    maxTransferBytes,
    chunkBytes,
    maxActiveTransfers,
    maxBufferedSendBytes,
    maxBufferedReceiveBytes,
    maxCompletedTransferIds,
    receiveTimeoutMs,
    maxMessageBytes,
  };
}

function readInteger(
  value: number,
  minimum: number,
  maximum: number,
  name: string,
): number {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new RangeError(
      `${name} must be a safe integer from ${minimum} through ${maximum}`,
    );
  }
  return value;
}

function isManifest(value: unknown): value is {
  size: number;
  chunkBytes: number;
  chunkCount: number;
  sha256: string;
} {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const manifest = value as Record<string, unknown>;
  return (
    Object.keys(manifest).length === 4 &&
    Number.isSafeInteger(manifest.size) &&
    (manifest.size as number) >= 0 &&
    Number.isSafeInteger(manifest.chunkBytes) &&
    (manifest.chunkBytes as number) > 0 &&
    Number.isSafeInteger(manifest.chunkCount) &&
    (manifest.chunkCount as number) >= 0 &&
    typeof manifest.sha256 === "string" &&
    /^[0-9a-f]{64}$/.test(manifest.sha256)
  );
}

function makeFrame(type: number, id: string, payload: Uint8Array): Uint8Array {
  const idBytes = hexToBytes(id);
  const frame = new Uint8Array(HEADER_BYTES + payload.byteLength);
  frame.set(MAGIC);
  frame[4] = type;
  frame.set(idBytes, 5);
  frame.set(payload, HEADER_BYTES);
  return frame;
}

function hasMagic(frame: Uint8Array): boolean {
  return (
    frame.byteLength >= MAGIC.byteLength &&
    MAGIC.every((byte, index) => frame[index] === byte)
  );
}

function createTransferId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return bytesToHex(bytes);
}

function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(value: string): Uint8Array {
  if (!/^[0-9a-f]{32}$/.test(value)) throw new TypeError("invalid transfer ID");
  const bytes = new Uint8Array(16);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const ownedBytes = new Uint8Array(bytes.byteLength);
  ownedBytes.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", ownedBytes.buffer);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function checkAbort(signal: AbortSignal): void {
  if (signal.aborted)
    throw new BinaryTransferError("cancelled", "Transfer was cancelled.");
}
