import {
  DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES,
  TransportError,
  type ConnectionState,
  type MessageHandler,
  type StateChangeHandler,
  type TransportConnection,
  type TransportStateChange,
  type Unsubscribe,
} from "./transport.js";

export const DEFAULT_WEBRTC_MAX_BUFFERED_BYTES = 1024 * 1024;
export const DEFAULT_WEBRTC_MAX_QUEUED_BYTES = 4 * 1024 * 1024;

export interface WebRTCTransportOptions {
  /** The provider-reported peer label. It is not an authenticated identity. */
  readonly peerId: string;
  /** Supply the negotiated SCTP limit when available; otherwise use the safe default. */
  readonly maxMessageBytes?: number;
  /** Maximum RTCDataChannel bufferedAmount before the serialized send waits. */
  readonly maxBufferedBytes?: number;
  /** Maximum total payload bytes held by outstanding send calls. */
  readonly maxQueuedBytes?: number;
}

/**
 * Adapt a caller-negotiated reliable ordered RTCDataChannel to the generic
 * transport contract. Connection creation, signaling, ICE and authentication
 * remain the caller's responsibility.
 */
export function createWebRTCTransportConnection(
  channel: RTCDataChannel,
  options: WebRTCTransportOptions,
): TransportConnection {
  return new WebRTCConnection(channel, options);
}

class WebRTCConnection implements TransportConnection {
  private currentState: ConnectionState;
  private readonly messageHandlers = new Set<MessageHandler>();
  private readonly stateHandlers = new Set<StateChangeHandler>();
  private sendTail: Promise<void> = Promise.resolve();
  private queuedBytes = 0;
  private readonly maxBufferedBytes: number;
  private readonly maxQueuedBytes: number;
  private readonly previousBinaryType: RTCDataChannel["binaryType"];
  private readonly terminalWaiters = new Set<(error: TransportError) => void>();
  private readonly onOpen = (): void => this.transition({ state: "connected" });
  private readonly onClosing = (): void =>
    this.transition({ state: "disconnected" });
  private readonly onClose = (): void =>
    this.transition({ state: "disconnected" });
  private readonly onError = (event: Event): void => {
    const detail =
      event instanceof ErrorEvent && event.message.length > 0
        ? event.message
        : "WebRTC data channel failed";
    this.transition({
      state: "failed",
      error: new TransportError("transport-failed", detail),
    });
  };
  private readonly onDataMessage = (event: MessageEvent): void => {
    if (!(event.data instanceof ArrayBuffer)) {
      this.transition({
        state: "failed",
        error: new TransportError(
          "transport-failed",
          "WebRTC data channel received a non-binary frame",
        ),
      });
      this.channel.close();
      return;
    }
    const frame = new Uint8Array(event.data);
    if (frame.byteLength > this.maxMessageBytes) {
      this.transition({
        state: "failed",
        error: new TransportError(
          "transport-failed",
          "WebRTC data channel received a frame above maxMessageBytes",
        ),
      });
      this.channel.close();
      return;
    }
    for (const handler of [...this.messageHandlers]) handler(frame.slice());
  };
  private readonly onBufferedAmountLow = (): void => {};

  constructor(
    private readonly channel: RTCDataChannel,
    options: WebRTCTransportOptions,
  ) {
    const maxMessageBytes =
      options.maxMessageBytes ?? DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES;
    this.maxBufferedBytes =
      options.maxBufferedBytes ?? DEFAULT_WEBRTC_MAX_BUFFERED_BYTES;
    this.maxQueuedBytes =
      options.maxQueuedBytes ?? DEFAULT_WEBRTC_MAX_QUEUED_BYTES;
    if (options.peerId.trim().length === 0) {
      throw new TypeError("peerId must not be empty");
    }
    for (const [name, value] of [
      ["maxMessageBytes", maxMessageBytes],
      ["maxBufferedBytes", this.maxBufferedBytes],
      ["maxQueuedBytes", this.maxQueuedBytes],
    ] as const) {
      if (!Number.isSafeInteger(value) || value < 1) {
        throw new RangeError(`${name} must be a positive safe integer`);
      }
    }
    if (this.maxBufferedBytes < maxMessageBytes) {
      throw new RangeError("maxBufferedBytes must be at least maxMessageBytes");
    }
    if (this.maxQueuedBytes < maxMessageBytes) {
      throw new RangeError("maxQueuedBytes must be at least maxMessageBytes");
    }
    if (
      !channel.ordered ||
      channel.maxRetransmits !== null ||
      channel.maxPacketLifeTime !== null
    ) {
      throw new TypeError(
        "WebRTC transport requires a reliable ordered data channel",
      );
    }

    this.peerId = options.peerId;
    this.maxMessageBytes = maxMessageBytes;
    this.previousBinaryType = channel.binaryType;
    // RTCDataChannel otherwise defaults to Blob in some implementations; the
    // contract requires ordered byte frames and must not reorder async Blob reads.
    channel.binaryType = "arraybuffer";
    this.currentState = stateFromChannel(channel.readyState);
    channel.addEventListener("open", this.onOpen);
    channel.addEventListener("closing", this.onClosing);
    channel.addEventListener("close", this.onClose);
    channel.addEventListener("error", this.onError);
    channel.addEventListener("message", this.onDataMessage);
    channel.addEventListener("bufferedamountlow", this.onBufferedAmountLow);
    if (this.isTerminal()) this.cleanup();
  }

  readonly peerId: string;
  readonly maxMessageBytes: number;

  get state(): ConnectionState {
    return this.currentState;
  }

  send(message: Uint8Array): Promise<void> {
    if (this.currentState !== "connected") {
      return Promise.reject(notConnectedError());
    }
    if (message.byteLength > this.maxMessageBytes) {
      return Promise.reject(
        new TransportError(
          "message-too-large",
          `Message exceeds maxMessageBytes (${this.maxMessageBytes})`,
        ),
      );
    }
    const snapshot = message.slice();
    if (this.queuedBytes + snapshot.byteLength > this.maxQueuedBytes) {
      return Promise.reject(
        new TransportError(
          "backpressure",
          `Outstanding sends exceed maxQueuedBytes (${this.maxQueuedBytes})`,
        ),
      );
    }
    this.queuedBytes += snapshot.byteLength;
    const operation = this.sendTail.then(async () => {
      await this.waitForBuffer(snapshot.byteLength);
      if (this.currentState !== "connected") throw notConnectedError();
      try {
        this.channel.send(snapshot);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "WebRTC send failed";
        const failure = new TransportError("transport-failed", message);
        this.transition({ state: "failed", error: failure });
        throw failure;
      }
    });
    this.sendTail = operation.catch(() => {});
    return operation.finally(() => {
      this.queuedBytes -= snapshot.byteLength;
    });
  }

  async disconnect(): Promise<void> {
    if (this.isTerminal()) return;
    this.transition({ state: "disconnected" });
    this.channel.close();
  }

  onMessage(handler: MessageHandler): Unsubscribe {
    if (this.isTerminal()) return () => {};
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onStateChange(handler: StateChangeHandler): Unsubscribe {
    if (this.isTerminal()) return () => {};
    this.stateHandlers.add(handler);
    return () => this.stateHandlers.delete(handler);
  }

  private async waitForBuffer(frameBytes: number): Promise<void> {
    const threshold = this.maxBufferedBytes - frameBytes;
    while (this.channel.bufferedAmount > threshold) {
      if (this.currentState !== "connected") throw notConnectedError();
      this.channel.bufferedAmountLowThreshold = threshold;
      await new Promise<void>((resolve, reject) => {
        const onLow = (): void => finish();
        const onTerminal = (error: TransportError): void => finish(error);
        const finish = (error?: TransportError): void => {
          this.channel.removeEventListener("bufferedamountlow", onLow);
          this.terminalWaiters.delete(onTerminal);
          if (error) reject(error);
          else resolve();
        };
        this.channel.addEventListener("bufferedamountlow", onLow, {
          once: true,
        });
        this.terminalWaiters.add(onTerminal);
        // Recheck after registration so a drain between the first check and
        // listener attachment cannot leave this send waiting forever.
        if (
          this.currentState !== "connected" ||
          this.channel.bufferedAmount <= threshold
        ) {
          onLow();
        }
      });
    }
  }

  private transition(change: TransportStateChange): void {
    if (this.isTerminal()) return;
    this.currentState = change.state;
    for (const handler of [...this.stateHandlers]) handler(change);
    if (this.isTerminal()) {
      const error =
        change.state === "failed" ? change.error : notConnectedError();
      for (const waiter of [...this.terminalWaiters]) waiter(error);
      this.messageHandlers.clear();
      this.stateHandlers.clear();
      this.cleanup();
      if (change.state === "failed") this.channel.close();
    }
  }

  private isTerminal(): boolean {
    return (
      this.currentState === "disconnected" || this.currentState === "failed"
    );
  }

  private cleanup(): void {
    this.channel.removeEventListener("open", this.onOpen);
    this.channel.removeEventListener("closing", this.onClosing);
    this.channel.removeEventListener("close", this.onClose);
    this.channel.removeEventListener("error", this.onError);
    this.channel.removeEventListener("message", this.onDataMessage);
    this.channel.removeEventListener(
      "bufferedamountlow",
      this.onBufferedAmountLow,
    );
    this.channel.binaryType = this.previousBinaryType;
  }
}

function stateFromChannel(state: RTCDataChannelState): ConnectionState {
  switch (state) {
    case "connecting":
      return "connecting";
    case "open":
      return "connected";
    case "closing":
    case "closed":
      return "disconnected";
  }
}

function notConnectedError(): TransportError {
  return new TransportError(
    "not-connected",
    "Cannot send on a connection that is not connected",
  );
}
