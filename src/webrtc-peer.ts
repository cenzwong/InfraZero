import {
  DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES,
  type TransportConnection,
  type Unsubscribe,
} from "./transport.js";
import { createWebRTCTransportConnection } from "./webrtc.js";
import type { ResourceBudgetContext } from "./resource-budget.js";

const channelBindings = new WeakMap<
  TransportConnection,
  () => Promise<WebRTCChannelBinding>
>();
let connectionNumber = 0;
declare const boundConnectionBrand: unique symbol;

export interface WebRTCChannelBinding {
  readonly localFingerprint: string;
  readonly remoteFingerprint: string;
}

export interface WebRTCPeerOptions {
  readonly maxMessageBytes?: number;
  /** Optional caller-shared runtime-local connection budget. */
  readonly resourceBudget?: ResourceBudgetContext;
}

export interface BoundWebRTCConnection extends TransportConnection {
  readonly [boundConnectionBrand]: true;
}

export interface WebRTCPeer {
  /** Create a reliable ordered data channel owned by this peer connection. */
  createConnection(label: string): BoundWebRTCConnection;
  /** Receive a reliable ordered data channel created by the remote peer. */
  onConnection(
    handler: (connection: BoundWebRTCConnection) => void,
  ): Unsubscribe;
  /** Stop accepting incoming channels and close only channels owned by this facade. */
  close(): Promise<void>;
}

/**
 * Own data-channel creation and receipt for the supplied peer connection.
 * This facade does not create the peer connection or perform signaling/ICE.
 */
export function createWebRTCPeer(
  peerConnection: RTCPeerConnection,
  options: WebRTCPeerOptions = {},
): WebRTCPeer {
  assertDataChannelOnlyPeer(peerConnection);
  const maxMessageBytes =
    options.maxMessageBytes ?? DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES;
  if (!Number.isSafeInteger(maxMessageBytes) || maxMessageBytes < 1) {
    throw new RangeError("maxMessageBytes must be a positive safe integer");
  }

  const handlers = new Set<(connection: BoundWebRTCConnection) => void>();
  const connections = new Set<TransportConnection>();
  const pendingIncoming: BoundWebRTCConnection[] = [];
  let closed = false;

  const deliver = (connection: BoundWebRTCConnection): void => {
    if (closed) {
      void connection.disconnect();
      return;
    }
    if (handlers.size === 0) {
      if (pendingIncoming.length >= 32) {
        void connection.disconnect("Too many unclaimed WebRTC data channels");
        return;
      }
      pendingIncoming.push(connection);
      return;
    }
    for (const handler of [...handlers]) handler(connection);
  };

  const onDataChannel = (event: RTCDataChannelEvent): void => {
    try {
      deliver(wrap(event.channel));
    } catch {
      event.channel.close();
    }
  };

  const wrap = (channel: RTCDataChannel): BoundWebRTCConnection => {
    const serial = ++connectionNumber;
    const connection = createWebRTCTransportConnection(channel, {
      peerId: `webrtc-connection:${serial}`,
      maxMessageBytes,
    }) as BoundWebRTCConnection;
    try {
      options.resourceBudget?.reserveConnection(connection);
    } catch (error) {
      void connection.disconnect("Runtime resource budget is exhausted");
      throw error;
    }
    connections.add(connection);
    const remove = connection.onStateChange((change) => {
      if (change.state === "disconnected" || change.state === "failed") {
        connections.delete(connection);
      }
    });
    void remove;
    channelBindings.set(connection, () => readChannelBinding(peerConnection));
    return connection;
  };

  peerConnection.addEventListener("datachannel", onDataChannel);

  return {
    createConnection(label) {
      if (closed) throw new Error("WebRTC peer facade is closed");
      if (
        typeof label !== "string" ||
        label.length === 0 ||
        label.length > 128
      ) {
        throw new TypeError("label must contain between 1 and 128 characters");
      }
      return wrap(peerConnection.createDataChannel(label, { ordered: true }));
    },
    onConnection(handler) {
      if (closed) throw new Error("WebRTC peer facade is closed");
      if (typeof handler !== "function")
        throw new TypeError("handler must be a function");
      handlers.add(handler);
      for (const connection of pendingIncoming.splice(0)) handler(connection);
      return () => handlers.delete(handler);
    },
    async close() {
      if (closed) return;
      closed = true;
      peerConnection.removeEventListener("datachannel", onDataChannel);
      handlers.clear();
      pendingIncoming.length = 0;
      await Promise.all(
        [...connections].map((connection) => connection.disconnect()),
      );
      connections.clear();
    },
  };
}

/** Internal capability lookup. Arbitrary channels cannot be paired with a peer connection. */
export function readWebRTCChannelBinding(
  connection: TransportConnection,
): Promise<WebRTCChannelBinding> {
  const read = channelBindings.get(connection);
  if (!read)
    throw new WebRTCChannelBindingError("connection-not-owned-by-peer-facade");
  return read();
}

/** Fixed, secret-free reason from a failed WebRTC channel-binding probe. */
export class WebRTCChannelBindingError extends Error {
  constructor(readonly code: string) {
    super("WebRTC channel binding failed");
    this.name = "WebRTCChannelBindingError";
  }
}

async function readChannelBinding(
  peerConnection: RTCPeerConnection,
): Promise<WebRTCChannelBinding> {
  try {
    assertDataChannelOnlyPeer(peerConnection);
  } catch {
    throw new WebRTCChannelBindingError("invalid-peer-configuration");
  }
  const sctpTransport = peerConnection.sctp?.transport;
  if (!sctpTransport) {
    throw new WebRTCChannelBindingError("sctp-transport-missing");
  }
  const deadline = Date.now() + 10_000;
  let dtlsTransport: RTCDtlsTransport = sctpTransport;
  while (Date.now() <= deadline) {
    dtlsTransport = peerConnection.sctp?.transport ?? sctpTransport;
    if (dtlsTransport?.state === "connected") break;
    if (
      dtlsTransport?.state === "failed" ||
      dtlsTransport?.state === "closed"
    ) {
      throw new WebRTCChannelBindingError("dtls-transport-unusable");
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  if (dtlsTransport?.state !== "connected") {
    throw new WebRTCChannelBindingError("dtls-transport-timeout");
  }
  if (typeof dtlsTransport.getRemoteCertificates !== "function") {
    throw new WebRTCChannelBindingError("remote-certificates-unavailable");
  }
  let certificates: ArrayBuffer[];
  try {
    certificates = dtlsTransport.getRemoteCertificates();
  } catch {
    throw new WebRTCChannelBindingError("remote-certificates-read-failed");
  }
  if (certificates.length === 0)
    throw new WebRTCChannelBindingError("remote-certificates-empty");

  let remoteFingerprints: string[];
  try {
    remoteFingerprints = await Promise.all(
      certificates.map(async (certificate) =>
        formatFingerprint(await crypto.subtle.digest("SHA-256", certificate)),
      ),
    );
  } catch {
    throw new WebRTCChannelBindingError("remote-certificate-digest-failed");
  }
  const localDescription = peerConnection.localDescription;
  if (typeof localDescription?.sdp !== "string") {
    throw new WebRTCChannelBindingError("local-description-missing");
  }
  const remoteDescription = peerConnection.remoteDescription;
  if (typeof remoteDescription?.sdp !== "string") {
    throw new WebRTCChannelBindingError("remote-description-missing");
  }
  const localFingerprint = readSdpFingerprint(localDescription.sdp, "local");
  const expectedRemoteFingerprint = readSdpFingerprint(
    remoteDescription.sdp,
    "remote",
  );
  if (!remoteFingerprints.includes(expectedRemoteFingerprint)) {
    throw new WebRTCChannelBindingError("remote-sdp-certificate-mismatch");
  }
  const remoteFingerprint = expectedRemoteFingerprint;
  return {
    localFingerprint,
    remoteFingerprint,
  };
}

function readSdpFingerprint(sdp: string, side: "local" | "remote"): string {
  const fingerprints = [
    ...sdp.matchAll(/^a=fingerprint:sha-256\s+([^\s\r\n]+)$/gim),
  ].map(([, value]) => {
    if (typeof value !== "string")
      throw new WebRTCChannelBindingError(`${side}-sdp-fingerprint-malformed`);
    try {
      return normalizeFingerprint(value);
    } catch {
      throw new WebRTCChannelBindingError(`${side}-sdp-fingerprint-malformed`);
    }
  });
  const uniqueFingerprints = [...new Set(fingerprints)];
  if (uniqueFingerprints.length === 0) {
    throw new WebRTCChannelBindingError(`${side}-sdp-fingerprint-missing`);
  }
  if (uniqueFingerprints.length !== 1) {
    throw new WebRTCChannelBindingError(`${side}-sdp-fingerprint-ambiguous`);
  }
  return uniqueFingerprints[0] as string;
}

function assertDataChannelOnlyPeer(peerConnection: RTCPeerConnection): void {
  if (peerConnection.getTransceivers().length !== 0) {
    throw new Error(
      "Authenticated WebRTC peers require a data-channel-only RTCPeerConnection",
    );
  }
}

function normalizeFingerprint(value: string): string {
  const normalized = value.toUpperCase();
  if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(normalized)) {
    throw new Error(
      "WebRTC supplied a malformed SHA-256 certificate fingerprint",
    );
  }
  return normalized;
}

function formatFingerprint(digest: ArrayBuffer): string {
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0").toUpperCase())
    .join(":");
}
