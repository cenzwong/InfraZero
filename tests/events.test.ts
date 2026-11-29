import { describe, expect, it } from "vitest";
import { createPeerEventHub, PeerEventError } from "../src/index.js";
import { createPeerEventHubCore } from "../src/events-core.js";
import type { AuthenticatedPeerSession } from "../src/pairing.js";
import { createInProcessTransportPair } from "../src/transport.js";
import type {
  ConnectionState,
  TransportConnection,
  TransportStateChange,
} from "../src/transport.js";

function session(
  fingerprint: string,
  capabilities: readonly string[] = ["events.read", "events.write"],
): AuthenticatedPeerSession {
  return {
    remoteIdentityFingerprint: fingerprint,
    capabilities,
    state: "authorized",
    isAuthorized: (capability) => capabilities.includes(capability),
    assertAuthorized(capability) {
      if (!capabilities.includes(capability)) throw new Error("not authorized");
    },
    close: async () => {},
  };
}

const core = () =>
  createPeerEventHubCore(
    {},
    (_connection, value): value is AuthenticatedPeerSession =>
      typeof value === "object" && value !== null,
  );

function stalledConnection(): TransportConnection {
  let state: ConnectionState = "connected";
  const messageHandlers = new Set<(bytes: Uint8Array) => void>();
  const stateHandlers = new Set<(change: TransportStateChange) => void>();
  return {
    peerId: "stalled-peer",
    maxMessageBytes: 64 * 1024,
    get state() {
      return state;
    },
    send: () => new Promise<void>(() => {}),
    async disconnect() {
      if (state !== "connected") return;
      state = "disconnected";
      for (const handler of [...stateHandlers])
        handler({ state: "disconnected" });
      messageHandlers.clear();
      stateHandlers.clear();
    },
    onMessage(handler) {
      messageHandlers.add(handler);
      return () => messageHandlers.delete(handler);
    },
    onStateChange(handler) {
      stateHandlers.add(handler);
      return () => stateHandlers.delete(handler);
    },
  };
}

describe("authenticated best-effort peer events", () => {
  it("rejects a structurally forged session at the public API boundary", () => {
    const hub = createPeerEventHub();
    const [connection] = createInProcessTransportPair();
    expect(() => hub.addPeer(connection, session("forged"))).toThrow(TypeError);
    hub.close();
  });

  it("directs an event and broadcasts only to peers with topic subscribers", async () => {
    const [leftOne, rightOne] = createInProcessTransportPair();
    const [leftTwo, rightTwo] = createInProcessTransportPair();
    const sender = core();
    const first = core();
    const second = core();
    sender.addPeer(leftOne, session("identity:first"));
    sender.addPeer(leftTwo, session("identity:second"));
    first.addPeer(rightOne, session("identity:sender-one"));
    second.addPeer(rightTwo, session("identity:sender-two"));
    const firstMessages: unknown[] = [];
    const secondMessages: unknown[] = [];
    first.subscribe("playlist.changed", "events.read", (payload) => {
      firstMessages.push(payload);
    });
    second.subscribe("direct.note", "events.read", (payload) => {
      secondMessages.push(payload);
    });

    const results = await sender.broadcast(
      "playlist.changed",
      { revision: 4 },
      { capability: "events.write" },
    );
    expect(results.map(({ outcome }) => outcome)).toEqual([
      "accepted-locally",
      "accepted-locally",
    ]);
    expect(firstMessages).toEqual([{ revision: 4 }]);
    expect(secondMessages).toEqual([]);

    const direct = await sender.sendTo(
      "identity:second",
      "direct.note",
      "hello",
      { capability: "events.write" },
    );
    expect(direct.outcome).toBe("accepted-locally");
    expect(secondMessages).toEqual(["hello"]);

    sender.close();
    first.close();
    second.close();
    await Promise.all([leftOne.disconnect(), leftTwo.disconnect()]);
  });

  it("does not dispatch unauthorized, oversized or malformed events", async () => {
    const [senderConnection, receiverConnection] =
      createInProcessTransportPair(256);
    const sender = core();
    const receiver = core();
    sender.addPeer(senderConnection, session("identity:receiver"));
    receiver.addPeer(
      receiverConnection,
      session("identity:sender", ["events.write"]),
    );
    let delivered = 0;
    const errors: string[] = [];
    receiver.subscribe("private.topic", "events.read", () => {
      delivered += 1;
    });
    receiver.onError((error) => errors.push(error.code));

    const unauthorized = await sender.broadcast("private.topic", "data", {
      capability: "events.write",
    });
    expect(unauthorized[0]?.outcome).toBe("accepted-locally");
    expect(delivered).toBe(0);
    expect(errors).toContain("not-authorized");

    const oversized = await sender.broadcast("private.topic", "x".repeat(512), {
      capability: "events.write",
    });
    expect(oversized[0]).toMatchObject({
      outcome: "failed",
      errorCode: "message-too-large",
    });
    expect(delivered).toBe(0);

    await senderConnection.send(new Uint8Array([0xff, 0x00]));
    expect(delivered).toBe(0);
    expect(errors).toContain("malformed");
    expect(receiverConnection.state).toBe("disconnected");
    sender.close();
    receiver.close();
  });

  it("drops duplicate event IDs and unsubscribes deterministically", async () => {
    const [left, right] = createInProcessTransportPair();
    const receiver = core();
    receiver.addPeer(right, session("identity:left"));
    let delivered = 0;
    const errors: string[] = [];
    const remove = receiver.subscribe("once", "events.read", () => {
      delivered += 1;
    });
    receiver.onError((error) => errors.push(error.code));
    const sender = core();
    sender.addPeer(left, session("identity:right"));
    await sender.sendTo("identity:right", "once", 1, {
      capability: "events.write",
    });
    const frame = new TextEncoder().encode(
      JSON.stringify({
        version: 1,
        type: "event",
        id: "stable-replay-id",
        name: "once",
        payload: 2,
      }),
    );
    await left.send(frame);
    await left.send(frame);
    expect(delivered).toBe(2);
    expect(errors).toContain("duplicate-id");
    remove();
    await sender.sendTo("identity:right", "once", 3, {
      capability: "events.write",
    });
    expect(delivered).toBe(2);
    sender.close();
    receiver.close();
    await left.disconnect();
  });

  it("does not let a peer that disconnects during fan-out stall other recipients", async () => {
    const hub = core();
    const stalled = stalledConnection();
    hub.addPeer(stalled, session("identity:stalled"));
    const broadcast = hub.broadcast("topic", "payload", {
      capability: "events.write",
    });
    await stalled.disconnect();
    const result = await broadcast;
    expect(result).toMatchObject([
      {
        outcome: "disconnected",
        remoteIdentityFingerprint: "identity:stalled",
      },
    ]);
    hub.close();
  });

  it("returns explicit errors for unknown peers and revoked capabilities", async () => {
    const [connection] = createInProcessTransportPair();
    const hub = core();
    hub.addPeer(connection, session("identity:peer", []));
    await expect(
      hub.sendTo("missing", "topic", null, { capability: "events.write" }),
    ).rejects.toBeInstanceOf(PeerEventError);
    await expect(
      hub.sendTo("identity:peer", "topic", null, {
        capability: "events.write",
      }),
    ).rejects.toMatchObject({
      code: "not-authorized",
    });
    hub.close();
    await connection.disconnect();
  });
});
