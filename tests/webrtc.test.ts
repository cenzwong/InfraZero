import { describe, expect, it } from "vitest";
import {
  createWebRTCTransportConnection,
  type TransportStateChange,
} from "../src/index.js";

class FakeDataChannel {
  binaryType: RTCDataChannel["binaryType"] = "blob";
  bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  ordered = true;
  maxRetransmits: number | null = null;
  maxPacketLifeTime: number | null = null;
  readyState: RTCDataChannelState = "connecting";
  readonly sent: Uint8Array[] = [];
  closed = false;
  private readonly listeners = new Map<
    string,
    Set<EventListenerOrEventListenerObject>
  >();
  private readonly wrapped = new Map<
    string,
    Map<EventListenerOrEventListenerObject, EventListenerOrEventListenerObject>
  >();

  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    if (!listener) return;
    const registered =
      typeof options === "object" && options.once
        ? (event: Event) => {
            this.removeEventListener(type, listener);
            if (typeof listener === "function") listener.call(this, event);
            else listener.handleEvent(event);
          }
        : listener;
    const current = this.listeners.get(type) ?? new Set();
    current.add(registered);
    this.listeners.set(type, current);
    const wrapped = this.wrapped.get(type) ?? new Map();
    wrapped.set(listener, registered);
    this.wrapped.set(type, wrapped);
  }

  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
  ): void {
    if (!listener) return;
    const registered = this.wrapped.get(type)?.get(listener) ?? listener;
    const current = this.listeners.get(type);
    current?.delete(registered);
    if (current?.size === 0) this.listeners.delete(type);
    this.wrapped.get(type)?.delete(listener);
    if (this.wrapped.get(type)?.size === 0) this.wrapped.delete(type);
  }

  dispatchEvent(event: Event): boolean {
    for (const listener of [...(this.listeners.get(event.type) ?? [])]) {
      if (typeof listener === "function") listener.call(this, event);
      else listener.handleEvent(event);
    }
    return !event.defaultPrevented;
  }

  listenerCount(): number {
    return [...this.listeners.values()].reduce(
      (total, set) => total + set.size,
      0,
    );
  }

  send(data: ArrayBuffer | ArrayBufferView): void {
    if (this.readyState !== "open") throw new Error("channel is not open");
    this.sent.push(
      data instanceof ArrayBuffer
        ? new Uint8Array(data).slice()
        : new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice(),
    );
  }

  close(): void {
    this.closed = true;
    this.readyState = "closed";
    this.dispatchEvent(new Event("close"));
  }

  open(): void {
    this.readyState = "open";
    this.dispatchEvent(new Event("open"));
  }

  deliver(data: unknown): void {
    this.dispatchEvent(new MessageEvent("message", { data }));
  }

  drain(amount: number): void {
    this.bufferedAmount = amount;
    this.dispatchEvent(new Event("bufferedamountlow"));
  }

  asRTCDataChannel(): RTCDataChannel {
    return this as unknown as RTCDataChannel;
  }
}

function makeConnection(
  channel: FakeDataChannel,
  overrides: Partial<{
    peerId: string;
    maxMessageBytes: number;
    maxBufferedBytes: number;
    maxQueuedBytes: number;
  }> = {},
) {
  return createWebRTCTransportConnection(channel.asRTCDataChannel(), {
    peerId: "test-peer",
    maxMessageBytes: 4,
    maxBufferedBytes: 8,
    maxQueuedBytes: 16,
    ...overrides,
  });
}

describe("browser WebRTC transport adapter", () => {
  it("maps connecting, open, error and terminal state changes", () => {
    const channel = new FakeDataChannel();
    const connection = makeConnection(channel);
    const changes: TransportStateChange[] = [];
    connection.onStateChange((change) => changes.push(change));
    expect(connection.state).toBe("connecting");

    channel.open();
    expect(connection.state).toBe("connected");
    channel.dispatchEvent(
      new ErrorEvent("error", { message: "ice/data failure" }),
    );
    expect(connection.state).toBe("failed");
    expect(changes.map(({ state }) => state)).toEqual(["connected", "failed"]);
    expect(channel.binaryType).toBe("blob");
  });

  it("maps a channel that is already closed to a terminal disconnected state", () => {
    const channel = new FakeDataChannel();
    channel.readyState = "closed";
    const connection = makeConnection(channel);
    expect(connection.state).toBe("disconnected");
    expect(channel.binaryType).toBe("blob");
    expect(channel.listenerCount()).toBe(0);
  });

  it("sends an owned byte snapshot and delivers independent binary copies", async () => {
    const channel = new FakeDataChannel();
    const connection = makeConnection(channel);
    channel.open();
    const outgoing = new Uint8Array([1, 2]);
    const send = connection.send(outgoing);
    outgoing[0] = 9;
    await send;
    expect(channel.sent).toHaveLength(1);
    expect(Array.from(channel.sent.at(0) ?? [])).toEqual([1, 2]);

    const received: number[][] = [];
    connection.onMessage((frame) => {
      received.push([...frame]);
      frame[0] = 7;
    });
    connection.onMessage((frame) => received.push([...frame]));
    channel.deliver(new Uint8Array([3, 4]).buffer);
    expect(received).toEqual([
      [3, 4],
      [3, 4],
    ]);
  });

  it("enforces the configured message limit and rejects text payloads", async () => {
    const channel = new FakeDataChannel();
    const connection = makeConnection(channel, { maxMessageBytes: 3 });
    channel.open();
    await connection.send(new Uint8Array([1, 2, 3]));
    await expect(
      connection.send(new Uint8Array([1, 2, 3, 4])),
    ).rejects.toMatchObject({
      code: "message-too-large",
    });
    channel.deliver("not binary");
    expect(connection.state).toBe("failed");
  });

  it("serializes backpressured frames and preserves invocation order", async () => {
    const channel = new FakeDataChannel();
    const connection = makeConnection(channel, {
      maxMessageBytes: 2,
      maxBufferedBytes: 3,
      maxQueuedBytes: 8,
    });
    channel.open();
    await connection.send(new Uint8Array([1, 1]));
    channel.bufferedAmount = 2;
    const pending = connection.send(new Uint8Array([2, 2]));
    await Promise.resolve();
    expect(channel.sent).toHaveLength(1);
    channel.drain(1);
    await pending;
    expect(channel.sent.map((frame) => [...frame])).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  it("rejects sends when the bounded outstanding queue is full", async () => {
    const channel = new FakeDataChannel();
    const connection = makeConnection(channel, {
      maxMessageBytes: 2,
      maxBufferedBytes: 2,
      maxQueuedBytes: 2,
    });
    channel.open();
    channel.bufferedAmount = 2;
    const pending = connection.send(new Uint8Array([1, 1]));
    await Promise.resolve();
    await expect(connection.send(new Uint8Array([2, 2]))).rejects.toMatchObject(
      {
        code: "backpressure",
      },
    );
    channel.drain(0);
    await pending;
  });

  it("reports send errors and rejects subsequent sends after failure", async () => {
    const channel = new FakeDataChannel();
    const connection = makeConnection(channel);
    channel.open();
    channel.readyState = "closed";
    await expect(connection.send(new Uint8Array([1]))).rejects.toMatchObject({
      code: "transport-failed",
    });
    expect(connection.state).toBe("failed");
    await expect(connection.send(new Uint8Array([1]))).rejects.toMatchObject({
      code: "not-connected",
    });
  });

  it("disconnects idempotently and removes provider listeners", async () => {
    const channel = new FakeDataChannel();
    const connection = makeConnection(channel);
    channel.open();
    await connection.disconnect();
    await connection.disconnect();
    expect(connection.state).toBe("disconnected");
    expect(channel.closed).toBe(true);
    expect(channel.binaryType).toBe("blob");
    expect(channel.listenerCount()).toBe(0);
  });

  it("validates configuration before mutating the supplied channel", () => {
    const channel = new FakeDataChannel();
    expect(() => makeConnection(channel, { maxMessageBytes: 9 })).toThrow(
      "maxBufferedBytes must be at least maxMessageBytes",
    );
    expect(channel.binaryType).toBe("blob");
    expect(channel.listenerCount()).toBe(0);
  });

  it("rejects unordered or unreliable data channels", () => {
    const channel = new FakeDataChannel();
    channel.ordered = false;
    expect(() => makeConnection(channel)).toThrow(
      "WebRTC transport requires a reliable ordered data channel",
    );
    expect(channel.binaryType).toBe("blob");
    expect(channel.listenerCount()).toBe(0);
  });
});
