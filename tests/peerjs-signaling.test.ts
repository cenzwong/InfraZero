import { describe, expect, it } from "vitest";
import {
  createPeerJSSignalingChannel,
  type PeerJSRawConnection,
} from "../src/peerjs-signaling.js";

function fixture() {
  const listeners = new Set<(value: unknown) => void>();
  const sent: Uint8Array[] = [];
  const dataChannel = {
    ordered: true,
    maxRetransmits: null,
    maxPacketLifeTime: null,
    readyState: "open",
    bufferedAmount: 0,
  } as unknown as RTCDataChannel;
  const connection: PeerJSRawConnection = {
    peer: "remote",
    open: true,
    serialization: "raw",
    bufferSize: 0,
    dataChannel,
    on(_event, handler) {
      listeners.add(handler);
    },
    off(_event, handler) {
      listeners.delete(handler);
    },
    send(bytes) {
      sent.push(bytes);
    },
  };
  return {
    connection,
    listeners,
    sent,
    dataChannel,
    emit(value: unknown) {
      for (const listener of listeners) listener(value);
    },
  };
}

describe("PeerJS raw signaling adapter", () => {
  it("uses raw reliable bytes, gives subscribers independent copies and detaches only its own listener", async () => {
    const f = fixture();
    let externalCalls = 0;
    const external = () => {
      externalCalls += 1;
    };
    f.connection.on("data", external);
    const adapter = createPeerJSSignalingChannel(f.connection);
    const received: number[][] = [];
    const first = adapter.onMessage((message) => {
      message.data[0] = 99;
    });
    adapter.onMessage((message) => received.push([...message.data]));
    f.emit(new Uint8Array([1, 2]));
    expect(received).toEqual([[1, 2]]);
    const outgoing = new Uint8Array([4, 5]);
    await adapter.send({ peerId: "remote", data: outgoing });
    outgoing[0] = 9;
    expect([...(f.sent[0] ?? [])]).toEqual([4, 5]);
    first();
    first();
    adapter.close();
    adapter.close();
    f.emit(new Uint8Array([3]));
    expect(externalCalls).toBe(2);
    expect(f.listeners.size).toBe(1);
    expect(received).toHaveLength(1);
  });

  it("rejects wrong transport modes, unauthorized routes, oversized messages and backpressure", async () => {
    const f = fixture();
    expect(() =>
      createPeerJSSignalingChannel({ ...f.connection, serialization: "json" }),
    ).toThrow(TypeError);
    const adapter = createPeerJSSignalingChannel(f.connection);
    await expect(
      adapter.send({ peerId: "other", data: new Uint8Array(1) }),
    ).rejects.toThrow("unavailable");
    await expect(
      adapter.send({ peerId: "remote", data: new Uint8Array(65537) }),
    ).rejects.toThrow("Invalid signaling message");
    Object.defineProperty(f.dataChannel, "bufferedAmount", {
      value: 1024 * 1024,
    });
    await expect(
      adapter.send({ peerId: "remote", data: new Uint8Array(1) }),
    ).rejects.toThrow("capacity exhausted");
    expect(f.sent).toHaveLength(0);
    adapter.close();
  });

  it("drops invalid and oversized inbound data and sanitizes provider send failures", async () => {
    const f = fixture();
    const adapter = createPeerJSSignalingChannel({
      ...f.connection,
      send() {
        throw new Error("synthetic-secret-peerjs");
      },
    });
    let count = 0;
    adapter.onMessage(() => {
      count += 1;
    });
    f.emit("untrusted string");
    f.emit(new Uint8Array(65537));
    expect(count).toBe(0);
    const error = await adapter
      .send({ peerId: "remote", data: new Uint8Array(1) })
      .catch((value: unknown) => value);
    expect(String(error)).toBe("Error: PeerJS signaling unavailable");
    expect(String(error)).not.toContain("synthetic-secret");
    adapter.close();
  });
});
