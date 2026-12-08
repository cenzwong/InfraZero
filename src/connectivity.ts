import type { TransportConnection, Unsubscribe } from "./transport.js";

/** Provider labels and signaling messages are untrusted routing metadata, not identities. */
export interface DiscoveredPeer {
  readonly id: string;
}

/** The caller owns the subscription and must unsubscribe when finished. */
export interface PeerDiscovery {
  onPeer(handler: (peer: DiscoveredPeer) => void): Unsubscribe;
}

/** An opaque message interpreted by the selected connection implementation. */
export interface SignalMessage {
  /** Recipient on send; sender on receipt. Neither value authenticates a peer. */
  readonly peerId: string;
  /** Provider-specific opaque bytes; callers and providers must impose size bounds. */
  readonly data: Uint8Array;
}

export interface SignalingChannel {
  /** Resolve when the provider accepts the message, not when the peer receives it. */
  send(message: SignalMessage, signal?: AbortSignal): Promise<void>;
  /** The caller owns the returned subscription. */
  onMessage(handler: (message: SignalMessage) => void): Unsubscribe;
}

/** ICE servers are explicitly supplied by the application. */
export interface IcePolicy {
  readonly iceServers: readonly RTCIceServer[];
  readonly iceTransportPolicy?: RTCIceTransportPolicy;
}

/**
 * The provider owns discovery, signaling and pending attempts until closed.
 * Successful connections are owned by the caller and disconnected separately.
 * The connection type preserves provider-specific channel binding capabilities.
 */
export interface ConnectivityProvider<
  Connection extends TransportConnection = TransportConnection,
> {
  readonly discovery: PeerDiscovery;
  readonly signaling: SignalingChannel;
  /** Establishes a transport only; authentication remains a separate step. */
  connect(
    peer: DiscoveredPeer,
    options: {
      readonly ice: IcePolicy;
      readonly signal: AbortSignal;
    },
  ): Promise<Connection>;
  /** Deliver incoming connections; each recipient owns its delivered connection. */
  onConnection(handler: (connection: Connection) => void): Unsubscribe;
  /** Idempotently release provider resources and stop pending operations. */
  close(): Promise<void>;
}

/** Create an optional provider; the application owns and closes the result. */
export type ConnectivityProviderFactory<
  Options,
  Connection extends TransportConnection = TransportConnection,
> = (
  options: Options,
  signal: AbortSignal,
) => Promise<ConnectivityProvider<Connection>>;
