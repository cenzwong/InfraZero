export type ConnectionState =
  | "connecting"
  | "connected"
  | "disconnected"
  | "failed";

export type TransportStateChange =
  | { readonly state: "connecting" }
  | { readonly state: "connected" }
  | { readonly state: "disconnected"; readonly reason?: string }
  | { readonly state: "failed"; readonly error: TransportError };

export type TransportErrorCode =
  | "not-connected"
  | "message-too-large"
  | "backpressure"
  | "transport-failed";

export class TransportError extends Error {
  constructor(
    readonly code: TransportErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "TransportError";
  }
}

export type MessageHandler = (message: Uint8Array) => void;
export type StateChangeHandler = (change: TransportStateChange) => void;
export type Unsubscribe = () => void;

/**
 * A provider-neutral, ordered byte connection to one transport peer.
 * `peerId` is provider metadata, not an authenticated InfraZero identity.
 */
export interface TransportConnection {
  readonly peerId: string;
  readonly state: ConnectionState;
  /** The provider's effective frame bound, when it can be determined. */
  readonly maxMessageBytes?: number;
  /**
   * Submit one owned snapshot of `message` to the ordered transport path.
   * Resolution means the provider accepted it; it does not mean that the
   * remote application processed it.
   */
  send(message: Uint8Array): Promise<void>;
  /** Gracefully close this connection and notify both ends when applicable. */
  disconnect(reason?: string): Promise<void>;
  /** Receive ordered frames. Each handler owns its byte array. */
  onMessage(handler: MessageHandler): Unsubscribe;
  /** Subscribe to future state transitions; read `state` for the current state. */
  onStateChange(handler: StateChangeHandler): Unsubscribe;
}

export const DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES = 64 * 1024;

/**
 * Create a deterministic pair for unit and contract tests. The synthetic peer
 * IDs have no authentication or cross-pair uniqueness guarantee.
 */
export function createInProcessTransportPair(
  maxMessageBytes = DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES,
): readonly [TransportConnection, TransportConnection] {
  if (!Number.isSafeInteger(maxMessageBytes) || maxMessageBytes < 1) {
    throw new RangeError("maxMessageBytes must be a positive safe integer");
  }

  const first = new InProcessConnection("in-process:peer-b", maxMessageBytes);
  const second = new InProcessConnection("in-process:peer-a", maxMessageBytes);
  first.connect(second);
  second.connect(first);
  return [first, second];
}

class InProcessConnection implements TransportConnection {
  private currentState: ConnectionState = "connected";
  private peer: InProcessConnection | undefined;
  private readonly messageHandlers = new Set<MessageHandler>();
  private readonly stateHandlers = new Set<StateChangeHandler>();

  constructor(
    readonly peerId: string,
    readonly maxMessageBytes: number,
  ) {}

  get state(): ConnectionState {
    return this.currentState;
  }

  connect(peer: InProcessConnection): void {
    this.peer = peer;
  }

  async send(message: Uint8Array): Promise<void> {
    const peer = this.peer;
    if (this.currentState !== "connected" || peer?.state !== "connected") {
      throw new TransportError(
        "not-connected",
        "Cannot send on a connection that is not connected",
      );
    }
    if (message.byteLength > this.maxMessageBytes) {
      throw new TransportError(
        "message-too-large",
        `Message exceeds maxMessageBytes (${this.maxMessageBytes})`,
      );
    }

    // Snapshot the caller's bytes before the promise boundary, then give each
    // receiver a separate copy so one handler cannot mutate another's frame.
    const frame = message.slice();
    for (const handler of [...peer.messageHandlers]) {
      handler(frame.slice());
    }
  }

  onMessage(handler: MessageHandler): Unsubscribe {
    if (this.currentState !== "connected") return () => {};
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onStateChange(handler: StateChangeHandler): Unsubscribe {
    if (
      this.currentState === "disconnected" ||
      this.currentState === "failed"
    ) {
      return () => {};
    }
    this.stateHandlers.add(handler);
    return () => this.stateHandlers.delete(handler);
  }

  async disconnect(reason?: string): Promise<void> {
    if (this.currentState !== "connected") return;

    const peer = this.peer;
    const change: TransportStateChange =
      reason === undefined
        ? { state: "disconnected" }
        : { state: "disconnected", reason };
    this.transition(change);
    peer?.transition(change);
    this.detach(peer);
  }

  private transition(change: TransportStateChange): void {
    if (
      this.currentState === "disconnected" ||
      this.currentState === "failed"
    ) {
      return;
    }
    this.currentState = change.state;
    for (const handler of [...this.stateHandlers]) {
      handler(change);
    }
    if (change.state === "disconnected" || change.state === "failed") {
      this.messageHandlers.clear();
      this.stateHandlers.clear();
    }
  }

  private detach(peer: InProcessConnection | undefined): void {
    this.peer = undefined;
    if (peer?.peer === this) peer.peer = undefined;
  }
}
