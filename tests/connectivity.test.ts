import { describe, expect, it } from "vitest";
import {
  createConnectionLifecycle,
  createInProcessTransportPair,
  createRpcPeer,
} from "../src/index.js";
import type {
  AuthenticatedPeerSession,
  BoundWebRTCConnection,
  ConnectivityProvider,
  ConnectivityProviderFactory,
  DiscoveredPeer,
  SignalMessage,
} from "../src/index.js";

// A type-level check: a WebRTC provider retains the channel-bound return type.
type BoundResult = Awaited<
  ReturnType<ConnectivityProvider<BoundWebRTCConnection>["connect"]>
>;
const preserveBoundType = (connection: BoundResult): BoundWebRTCConnection =>
  connection;
void preserveBoundType;

function fixtureFactory(): ConnectivityProviderFactory<{ fail?: boolean }> {
  return async (options, creationSignal) => {
    if (creationSignal.aborted) throw new Error("creation aborted");
    const peers = new Set<(peer: DiscoveredPeer) => void>();
    const messages = new Set<(message: SignalMessage) => void>();
    const incoming = new Set<
      (connection: ReturnType<typeof createInProcessTransportPair>[0]) => void
    >();
    const attempts = new Set<AbortController>();
    let closed = false;
    return {
      discovery: {
        onPeer(handler) {
          peers.add(handler);
          handler({ id: "untrusted-peer" });
          return () => {
            peers.delete(handler);
          };
        },
      },
      signaling: {
        async send(message, signal) {
          if (closed || signal?.aborted)
            throw new Error("signaling unavailable");
          for (const handler of messages) handler(message);
          if (message.peerId === "incoming") {
            for (const handler of incoming)
              handler(createInProcessTransportPair()[0]);
          }
        },
        onMessage(handler) {
          messages.add(handler);
          return () => {
            messages.delete(handler);
          };
        },
      },
      async connect(_peer, { signal }) {
        if (closed || signal.aborted || options.fail)
          throw new Error("connect failed");
        const attempt = new AbortController();
        attempts.add(attempt);
        try {
          await new Promise<void>((resolve, reject) => {
            const abort = () => reject(new Error("connect aborted"));
            signal.addEventListener("abort", abort, { once: true });
            attempt.signal.addEventListener("abort", abort, { once: true });
            queueMicrotask(() => {
              signal.removeEventListener("abort", abort);
              attempt.signal.removeEventListener("abort", abort);
              resolve();
            });
          });
          return createInProcessTransportPair()[0];
        } finally {
          attempts.delete(attempt);
        }
      },
      onConnection(handler) {
        incoming.add(handler);
        return () => {
          incoming.delete(handler);
        };
      },
      async close() {
        if (closed) return;
        closed = true;
        for (const attempt of attempts) attempt.abort();
        peers.clear();
        messages.clear();
        incoming.clear();
      },
    };
  };
}

describe("optional connectivity provider contract", () => {
  it("creates a provider, routes untrusted discovery/signaling, and cleans up subscriptions", async () => {
    const provider = await fixtureFactory()({}, new AbortController().signal);
    const found: string[] = [];
    const received: string[] = [];
    const unsubscribePeer = provider.discovery.onPeer((peer) =>
      found.push(peer.id),
    );
    const unsubscribeMessage = provider.signaling.onMessage((message) =>
      received.push(message.peerId),
    );
    await provider.signaling.send({
      peerId: "route",
      data: new Uint8Array([1]),
    });
    unsubscribePeer();
    unsubscribeMessage();
    await provider.signaling.send({
      peerId: "ignored",
      data: new Uint8Array([2]),
    });
    expect(found).toEqual(["untrusted-peer"]);
    expect(received).toEqual(["route"]);
    const connections: ReturnType<typeof createInProcessTransportPair>[0][] =
      [];
    const unsubscribeIncoming = provider.onConnection((connection) =>
      connections.push(connection),
    );
    await provider.signaling.send({
      peerId: "incoming",
      data: new Uint8Array(),
    });
    unsubscribeIncoming();
    await provider.signaling.send({
      peerId: "incoming",
      data: new Uint8Array(),
    });
    expect(connections).toHaveLength(1);
    await provider.close();
    await provider.close();
    expect(connections[0]?.state).toBe("connected");
    await connections[0]?.disconnect();
    await expect(
      provider.signaling.send({ peerId: "x", data: new Uint8Array() }),
    ).rejects.toThrow();
  });

  it("integrates connection success, disconnect, failure and cleanup with the existing lifecycle", async () => {
    const provider = await fixtureFactory()({}, new AbortController().signal);
    const lifecycle = createConnectionLifecycle(
      (signal) =>
        provider.connect(
          { id: "untrusted-peer" },
          { ice: { iceServers: [] }, signal },
        ),
      { maxAttempts: 1 },
    );
    const connection = await lifecycle.ready;
    expect(connection.state).toBe("connected");
    expect(() =>
      createRpcPeer(connection, {
        peerId: "untrusted-peer",
      } as unknown as AuthenticatedPeerSession),
    ).toThrow(/bound to this connection/);
    await connection.disconnect();
    expect(lifecycle.state).toBe("failed");
    await lifecycle.close();
    await provider.close();

    const failing = await fixtureFactory()(
      { fail: true },
      new AbortController().signal,
    );
    const failed = createConnectionLifecycle(
      (signal) =>
        failing.connect({ id: "peer" }, { ice: { iceServers: [] }, signal }),
      { maxAttempts: 1 },
    );
    await expect(failed.ready).rejects.toMatchObject({
      code: "attempt-failed",
    });
    await failed.close();
    await failing.close();
  });

  it("cancels pending attempts on abort and provider close", async () => {
    const factory = fixtureFactory();
    const cancelled = new AbortController();
    cancelled.abort();
    await expect(factory({}, cancelled.signal)).rejects.toThrow(
      "creation aborted",
    );
    const provider = await factory({}, new AbortController().signal);
    const attempt = new AbortController();
    const pending = provider.connect(
      { id: "peer" },
      { ice: { iceServers: [] }, signal: attempt.signal },
    );
    attempt.abort();
    await expect(pending).rejects.toThrow("connect aborted");
    const pendingClose = provider.connect(
      { id: "peer" },
      { ice: { iceServers: [] }, signal: new AbortController().signal },
    );
    await provider.close();
    await expect(pendingClose).rejects.toThrow("connect aborted");
  });
});
