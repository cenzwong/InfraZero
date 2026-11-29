import {
  decodeEnvelope,
  encodeEnvelope,
  ProtocolCodecError,
  type ProtocolEnvelope,
  type ProtocolValue,
} from "./protocol.js";
import {
  DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES,
  type TransportConnection,
  type Unsubscribe,
} from "./transport.js";
import type { AuthenticatedPeerSession } from "./pairing.js";

export const DEFAULT_EVENT_MAX_PEERS = 64;
export const DEFAULT_EVENT_MAX_SUBSCRIPTIONS = 128;
export const DEFAULT_EVENT_MAX_RECENT_IDS = 256;
export const EVENT_HARD_MAX_PEERS = 256;
export const EVENT_HARD_MAX_SUBSCRIPTIONS = 1024;
export const EVENT_HARD_MAX_RECENT_IDS = 4096;

export type PeerEventErrorCode =
  | "closed"
  | "peer-not-found"
  | "disconnected"
  | "not-authorized"
  | "message-too-large"
  | "malformed"
  | "duplicate-id"
  | "resource-exhausted"
  | "invalid-event"
  | "send-failed"
  | "handler-failed";

export class PeerEventError extends Error {
  constructor(
    readonly code: PeerEventErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PeerEventError";
  }
}

export interface PeerEventContext {
  readonly remoteIdentityFingerprint: string;
}

export interface PeerEventDelivery {
  readonly remoteIdentityFingerprint: string;
  readonly messageId: string;
  readonly outcome:
    | "accepted-locally"
    | "unauthorized"
    | "disconnected"
    | "failed";
  readonly errorCode?: PeerEventErrorCode;
}

export interface PeerEventHubOptions {
  readonly maxPeers?: number;
  readonly maxSubscriptions?: number;
  readonly maxRecentEventIds?: number;
  readonly maxMessageBytes?: number;
}

export interface PeerEventHub {
  addPeer(
    connection: TransportConnection,
    session: AuthenticatedPeerSession,
  ): Unsubscribe;
  subscribe(
    topic: string,
    requiredCapability: string,
    handler: (
      payload: ProtocolValue,
      context: PeerEventContext,
    ) => void | Promise<void>,
  ): Unsubscribe;
  sendTo(
    remoteIdentityFingerprint: string,
    topic: string,
    payload: ProtocolValue,
    options: { readonly capability: string },
  ): Promise<PeerEventDelivery>;
  broadcast(
    topic: string,
    payload: ProtocolValue,
    options: { readonly capability: string },
  ): Promise<readonly PeerEventDelivery[]>;
  onError(
    handler: (error: PeerEventError, context?: PeerEventContext) => void,
  ): Unsubscribe;
  close(): void;
}

interface PeerRecord {
  readonly connection: TransportConnection;
  readonly session: AuthenticatedPeerSession;
  readonly completedIds: Map<string, true>;
  readonly disconnected: Promise<void>;
  readonly markDisconnected: () => void;
  removeMessage: Unsubscribe;
  removeState: Unsubscribe;
  closed: boolean;
}

interface Subscription {
  readonly capability: string;
  readonly handler: (
    payload: ProtocolValue,
    context: PeerEventContext,
  ) => void | Promise<void>;
}

interface ResolvedOptions {
  readonly maxPeers: number;
  readonly maxSubscriptions: number;
  readonly maxRecentEventIds: number;
  readonly maxMessageBytes: number;
}

/** Internal core accepts a capability-session guard so unit tests can isolate fan-out mechanics. */
export function createPeerEventHubCore(
  options: PeerEventHubOptions = {},
  isSession: (
    connection: TransportConnection,
    value: unknown,
  ) => value is AuthenticatedPeerSession,
): PeerEventHub {
  const limits = resolveOptions(options);
  const peers = new Map<string, PeerRecord>();
  const subscriptions = new Map<string, Set<Subscription>>();
  const errorHandlers = new Set<
    (error: PeerEventError, context?: PeerEventContext) => void
  >();
  let subscriptionCount = 0;
  let nextId = 0;
  let closed = false;

  const report = (error: PeerEventError, context?: PeerEventContext): void => {
    for (const handler of [...errorHandlers]) {
      try {
        handler(error, context);
      } catch {
        // Error observers cannot interrupt delivery or cleanup.
      }
    }
  };

  const detachPeer = (fingerprint: string, record: PeerRecord): void => {
    if (record.closed) return;
    record.closed = true;
    if (peers.get(fingerprint) === record) peers.delete(fingerprint);
    record.removeMessage();
    record.removeState();
    record.markDisconnected();
  };

  const sendFrame = async (
    record: PeerRecord,
    topic: string,
    payload: ProtocolValue,
    capability: string,
    messageId: string,
  ): Promise<PeerEventDelivery> => {
    const fingerprint = record.session.remoteIdentityFingerprint;
    const context = { remoteIdentityFingerprint: fingerprint };
    if (record.closed || record.connection.state !== "connected") {
      return { ...context, messageId, outcome: "disconnected" };
    }
    try {
      record.session.assertAuthorized(capability);
    } catch {
      return { ...context, messageId, outcome: "unauthorized" };
    }

    let bytes: Uint8Array;
    try {
      bytes = encodeEnvelope(
        { version: 1, type: "event", id: messageId, name: topic, payload },
        {
          maxMessageBytes: Math.min(
            limits.maxMessageBytes,
            record.connection.maxMessageBytes ??
              DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES,
          ),
        },
      );
    } catch (error) {
      const code =
        error instanceof ProtocolCodecError &&
        error.code === "message-too-large"
          ? "message-too-large"
          : "invalid-event";
      return { ...context, messageId, outcome: "failed", errorCode: code };
    }

    try {
      const accepted = record.connection.send(bytes).then(
        () => true,
        () => false,
      );
      const completed = await Promise.race([
        accepted,
        record.disconnected.then(() => false),
      ]);
      return completed
        ? { ...context, messageId, outcome: "accepted-locally" }
        : { ...context, messageId, outcome: "disconnected" };
    } catch {
      return {
        ...context,
        messageId,
        outcome: "failed",
        errorCode: "send-failed",
      };
    }
  };

  const newId = (): string => {
    nextId += 1;
    return `${crypto.randomUUID()}-${nextId.toString(36)}`;
  };

  const rememberId = (record: PeerRecord, id: string): boolean => {
    if (record.completedIds.has(id)) return false;
    record.completedIds.set(id, true);
    while (record.completedIds.size > limits.maxRecentEventIds) {
      const oldest = record.completedIds.keys().next().value as
        | string
        | undefined;
      if (oldest === undefined) break;
      record.completedIds.delete(oldest);
    }
    return true;
  };

  const failPeer = (
    fingerprint: string,
    record: PeerRecord,
    error: PeerEventError,
  ): void => {
    const context = { remoteIdentityFingerprint: fingerprint };
    report(error, context);
    detachPeer(fingerprint, record);
    void record.connection.disconnect(`InfraZero event ${error.code}`);
  };

  return {
    addPeer(connection, session) {
      if (closed) throw new PeerEventError("closed", "Event hub is closed.");
      if (!isSession(connection, session))
        throw new TypeError(
          "Events require a browser-pairing session bound to this connection",
        );
      if (connection.state !== "connected") {
        throw new PeerEventError(
          "disconnected",
          "Peer connection is not connected.",
        );
      }
      if (peers.size >= limits.maxPeers) {
        throw new PeerEventError(
          "resource-exhausted",
          "Peer event capacity is full.",
        );
      }
      const fingerprint = session.remoteIdentityFingerprint;
      if (peers.has(fingerprint)) {
        throw new PeerEventError(
          "invalid-event",
          "An authenticated peer is already registered.",
        );
      }

      let markDisconnected = (): void => {};
      const disconnected = new Promise<void>((resolve) => {
        markDisconnected = resolve;
      });
      const record: PeerRecord = {
        connection,
        session,
        completedIds: new Map(),
        disconnected,
        markDisconnected,
        removeMessage: () => {},
        removeState: () => {},
        closed: false,
      };
      const onMessage = (bytes: Uint8Array): void => {
        if (record.closed) return;
        let envelope: ProtocolEnvelope;
        try {
          envelope = decodeEnvelope(bytes, {
            maxMessageBytes: Math.min(
              limits.maxMessageBytes,
              connection.maxMessageBytes ?? DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES,
            ),
          });
        } catch {
          failPeer(
            fingerprint,
            record,
            new PeerEventError(
              "malformed",
              "Malformed or oversized event frame.",
            ),
          );
          return;
        }
        if (envelope.type !== "event") return;
        const context = { remoteIdentityFingerprint: fingerprint };
        if (!rememberId(record, envelope.id)) {
          report(
            new PeerEventError(
              "duplicate-id",
              "Event ID was already received.",
            ),
            context,
          );
          return;
        }
        const listeners = subscriptions.get(envelope.name);
        if (!listeners) return;
        for (const subscription of [...listeners]) {
          try {
            session.assertAuthorized(subscription.capability);
          } catch {
            report(
              new PeerEventError(
                "not-authorized",
                "Event is outside the authenticated capability scope.",
              ),
              context,
            );
            continue;
          }
          try {
            const result = subscription.handler(envelope.payload, context);
            if (result instanceof Promise) {
              void result.catch(() =>
                report(
                  new PeerEventError("handler-failed", "Event handler failed."),
                  context,
                ),
              );
            }
          } catch {
            report(
              new PeerEventError("handler-failed", "Event handler failed."),
              context,
            );
          }
        }
      };
      record.removeMessage = connection.onMessage(onMessage);
      record.removeState = connection.onStateChange((change) => {
        if (change.state === "disconnected" || change.state === "failed") {
          detachPeer(fingerprint, record);
        }
      });
      peers.set(fingerprint, record);
      return () => detachPeer(fingerprint, record);
    },
    subscribe(topic, requiredCapability, handler) {
      if (closed) throw new PeerEventError("closed", "Event hub is closed.");
      validateName(topic, "topic");
      validateCapability(requiredCapability);
      if (typeof handler !== "function")
        throw new TypeError("handler must be a function");
      if (subscriptionCount >= limits.maxSubscriptions) {
        throw new PeerEventError(
          "resource-exhausted",
          "Event subscription capacity is full.",
        );
      }
      const subscription: Subscription = {
        capability: requiredCapability,
        handler,
      };
      const listeners = subscriptions.get(topic) ?? new Set<Subscription>();
      listeners.add(subscription);
      subscriptions.set(topic, listeners);
      subscriptionCount += 1;
      return () => {
        if (!listeners.delete(subscription)) return;
        subscriptionCount -= 1;
        if (listeners.size === 0) subscriptions.delete(topic);
      };
    },
    async sendTo(remoteIdentityFingerprint, topic, payload, sendOptions) {
      if (closed) throw new PeerEventError("closed", "Event hub is closed.");
      validateName(topic, "topic");
      validateCapability(sendOptions?.capability);
      const record = peers.get(remoteIdentityFingerprint);
      if (!record)
        throw new PeerEventError(
          "peer-not-found",
          "Authenticated peer is not connected.",
        );
      try {
        record.session.assertAuthorized(sendOptions.capability);
      } catch {
        throw new PeerEventError(
          "not-authorized",
          "Event is outside the authenticated capability scope.",
        );
      }
      const result = await sendFrame(
        record,
        topic,
        payload,
        sendOptions.capability,
        newId(),
      );
      if (result.outcome === "failed") {
        throw new PeerEventError(
          result.errorCode ?? "send-failed",
          "Event was not accepted by the transport.",
        );
      }
      if (result.outcome === "disconnected") {
        throw new PeerEventError(
          "disconnected",
          "Peer disconnected before the event was accepted.",
        );
      }
      if (result.outcome === "unauthorized") {
        throw new PeerEventError(
          "not-authorized",
          "Event is outside the authenticated capability scope.",
        );
      }
      return result;
    },
    async broadcast(topic, payload, sendOptions) {
      if (closed) throw new PeerEventError("closed", "Event hub is closed.");
      validateName(topic, "topic");
      validateCapability(sendOptions?.capability);
      const messageId = newId();
      const destinations = [...peers.values()];
      return Promise.all(
        destinations.map(async (record) => {
          if (!record.session.isAuthorized(sendOptions.capability)) {
            return {
              remoteIdentityFingerprint:
                record.session.remoteIdentityFingerprint,
              messageId,
              outcome: "unauthorized" as const,
            };
          }
          return sendFrame(
            record,
            topic,
            payload,
            sendOptions.capability,
            messageId,
          );
        }),
      );
    },
    onError(handler) {
      if (closed) throw new PeerEventError("closed", "Event hub is closed.");
      if (typeof handler !== "function")
        throw new TypeError("handler must be a function");
      errorHandlers.add(handler);
      return () => errorHandlers.delete(handler);
    },
    close() {
      if (closed) return;
      closed = true;
      for (const [fingerprint, record] of peers)
        detachPeer(fingerprint, record);
      peers.clear();
      subscriptions.clear();
      errorHandlers.clear();
      subscriptionCount = 0;
    },
  };
}

function resolveOptions(options: PeerEventHubOptions): ResolvedOptions {
  return {
    maxPeers: readLimit(
      options.maxPeers ?? DEFAULT_EVENT_MAX_PEERS,
      1,
      EVENT_HARD_MAX_PEERS,
      "maxPeers",
    ),
    maxSubscriptions: readLimit(
      options.maxSubscriptions ?? DEFAULT_EVENT_MAX_SUBSCRIPTIONS,
      1,
      EVENT_HARD_MAX_SUBSCRIPTIONS,
      "maxSubscriptions",
    ),
    maxRecentEventIds: readLimit(
      options.maxRecentEventIds ?? DEFAULT_EVENT_MAX_RECENT_IDS,
      1,
      EVENT_HARD_MAX_RECENT_IDS,
      "maxRecentEventIds",
    ),
    maxMessageBytes: readLimit(
      options.maxMessageBytes ?? DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES,
      1,
      DEFAULT_TRANSPORT_MAX_MESSAGE_BYTES,
      "maxMessageBytes",
    ),
  };
}

function readLimit(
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

function validateName(value: string, label: string): void {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 128 ||
    hasControl(value)
  ) {
    throw new PeerEventError(
      "invalid-event",
      `${label} must be a printable string of at most 128 characters.`,
    );
  }
}

function validateCapability(value: string): void {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 128 ||
    hasControl(value)
  ) {
    throw new PeerEventError(
      "invalid-event",
      "Capability must be a printable string of at most 128 characters.",
    );
  }
}

function hasControl(value: string): boolean {
  return [...value].some((character) => {
    const code = character.codePointAt(0) ?? 0;
    return code < 0x20 || code === 0x7f;
  });
}
