import { describe, expect, it } from "vitest";
import {
  createBinaryTransferPeer,
  createInProcessTransportPair,
  TRANSFER_HARD_MAX_BYTES,
} from "../src/index.js";
import type { BinaryTransferError } from "../src/index.js";
import type { TransportConnection as TransportConnectionType } from "../src/transport.js";
import { runBinaryTransferContract } from "./transfer-contract.js";

function connectionWithSend(
  connection: TransportConnectionType,
  transform: (bytes: Uint8Array) => Uint8Array | undefined,
): TransportConnectionType {
  const base: Omit<TransportConnectionType, "maxMessageBytes"> = {
    get peerId() {
      return connection.peerId;
    },
    get state() {
      return connection.state;
    },
    send(bytes) {
      const transformed = transform(bytes.slice());
      return transformed === undefined
        ? Promise.resolve()
        : connection.send(transformed);
    },
    disconnect: (reason) => connection.disconnect(reason),
    onMessage: (handler) => connection.onMessage(handler),
    onStateChange: (handler) => connection.onStateChange(handler),
  };
  return connection.maxMessageBytes === undefined
    ? base
    : { ...base, maxMessageBytes: connection.maxMessageBytes };
}

async function waitForError(
  errors: readonly BinaryTransferError[],
  expected: BinaryTransferError["code"],
): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (errors.some(({ code }) => code === expected)) return;
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  throw new Error(`Timed out waiting for transfer error: ${expected}`);
}

describe("bounded binary transfer", () => {
  it("passes a representative digest-checked transfer over the in-process pair", async () => {
    const result = await runBinaryTransferContract(
      () => createInProcessTransportPair(),
      createBinaryTransferPeer,
      "in-process",
    );
    expect(result.bytes).toBe(256 * 1024 + 37);
    expect(result.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("transfers an empty file and the exact configured maximum", async () => {
    const [leftConnection, rightConnection] = createInProcessTransportPair();
    const left = createBinaryTransferPeer(leftConnection, {
      maxTransferBytes: 8,
      chunkBytes: 4,
    });
    const right = createBinaryTransferPeer(rightConnection, {
      maxTransferBytes: 8,
      chunkBytes: 4,
    });
    const values: Uint8Array[] = [];
    let resolveCount: (() => void) | undefined;
    const completed = new Promise<void>((resolve) => {
      resolveCount = resolve;
    });
    right.onTransfer(({ bytes }) => {
      values.push(bytes);
      if (values.length === 2) resolveCount?.();
    });

    expect((await left.send(new Uint8Array())).size).toBe(0);
    expect(
      (await left.send(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]))).size,
    ).toBe(8);
    await completed;
    expect(values.map((bytes) => Array.from(bytes))).toEqual([
      [],
      [0, 1, 2, 3, 4, 5, 6, 7],
    ]);
    await expect(left.send(new Uint8Array(9))).rejects.toMatchObject({
      code: "transfer-too-large",
    });
    left.close();
    right.close();
    await leftConnection.disconnect();
  });

  it("does not include rejected transfer contents in generated errors", async () => {
    const [connection] = createInProcessTransportPair();
    const transfer = createBinaryTransferPeer(connection, {
      maxTransferBytes: 2,
    });
    const sentinel = "synthetic-secret-transfer-payload-51af";

    let thrown: unknown;
    try {
      await transfer.send(new TextEncoder().encode(sentinel));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toMatchObject({
      code: "transfer-too-large",
      message: "Transfer exceeds the configured limit.",
    });
    expect(String(thrown)).not.toContain(sentinel);

    transfer.close();
    await connection.disconnect();
  });

  it("rejects an over-limit manifest before allocating its declared buffer", async () => {
    const [leftConnection, rightConnection] = createInProcessTransportPair();
    const receiver = createBinaryTransferPeer(rightConnection, {
      maxTransferBytes: 64,
      maxBufferedReceiveBytes: 8,
      chunkBytes: 4,
    });
    const sender = createBinaryTransferPeer(leftConnection, {
      maxTransferBytes: 64,
      chunkBytes: 4,
    });
    const errors: BinaryTransferError[] = [];
    receiver.onError((error) => errors.push(error));
    await expect(sender.send(new Uint8Array(16))).rejects.toMatchObject({
      code: "cancelled",
    });
    expect(errors.map(({ code }) => code)).toContain("receive-buffer-full");
    sender.close();
    receiver.close();
    await leftConnection.disconnect();
  });

  it("rejects corruption and a missing chunk, releasing the receiver state", async () => {
    for (const corruption of ["bytes", "drop-chunk"] as const) {
      const [leftConnection, rightConnection] = createInProcessTransportPair();
      let chunkCount = 0;
      const intercepted = connectionWithSend(leftConnection, (frame) => {
        if (frame[4] !== 2) return frame;
        chunkCount += 1;
        if (corruption === "drop-chunk" && chunkCount === 2) return undefined;
        if (corruption === "bytes" && chunkCount > 1) return frame;
        const lastIndex = frame.byteLength - 1;
        if (corruption === "bytes")
          frame[lastIndex] = (frame[lastIndex] ?? 0) ^ 1;
        return frame;
      });
      const sender = createBinaryTransferPeer(intercepted, { chunkBytes: 4 });
      const receiver = createBinaryTransferPeer(rightConnection, {
        chunkBytes: 4,
      });
      const errors: BinaryTransferError[] = [];
      receiver.onError((error) => errors.push(error));
      const send = sender.send(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));
      if (corruption === "drop-chunk") {
        await expect(send).rejects.toMatchObject({ code: "cancelled" });
      } else {
        await expect(send).resolves.toMatchObject({ size: 8 });
      }
      await waitForError(
        errors,
        corruption === "bytes" ? "integrity-mismatch" : "length-mismatch",
      );
      sender.close();
      receiver.close();
      await leftConnection.disconnect();
    }
  });

  it("rejects out-of-order chunks", async () => {
    const [leftConnection, rightConnection] = createInProcessTransportPair();
    const intercepted = connectionWithSend(leftConnection, (frame) => {
      if (frame[4] === 2) new DataView(frame.buffer).setUint32(21, 2, false);
      return frame;
    });
    const sender = createBinaryTransferPeer(intercepted, { chunkBytes: 4 });
    const receiver = createBinaryTransferPeer(rightConnection, {
      chunkBytes: 4,
    });
    const errors: BinaryTransferError[] = [];
    receiver.onError((error) => errors.push(error));
    await expect(
      sender.send(new Uint8Array([1, 2, 3, 4])),
    ).rejects.toMatchObject({
      code: "cancelled",
    });
    expect(errors.map(({ code }) => code)).toContain("out-of-order-chunk");
    sender.close();
    receiver.close();
    await leftConnection.disconnect();
  });

  it("times out incomplete receives and releases partial buffers", async () => {
    const [leftConnection, rightConnection] = createInProcessTransportPair();
    const intercepted = connectionWithSend(leftConnection, (frame) =>
      frame[4] === 2 || frame[4] === 3 ? undefined : frame,
    );
    const sender = createBinaryTransferPeer(intercepted, { chunkBytes: 4 });
    const receiver = createBinaryTransferPeer(rightConnection, {
      chunkBytes: 4,
      receiveTimeoutMs: 10,
      maxActiveTransfers: 1,
      maxBufferedReceiveBytes: 16,
    });
    const errors: BinaryTransferError[] = [];
    receiver.onError((error) => errors.push(error));
    await sender.send(new Uint8Array(8));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(errors.map(({ code }) => code)).toContain("receive-timeout");
    sender.close();
    receiver.close();
    await leftConnection.disconnect();
  });

  it("cancels on AbortSignal and bounds configured concurrency and memory", async () => {
    const [leftConnection, rightConnection] = createInProcessTransportPair();
    const sender = createBinaryTransferPeer(leftConnection, {
      maxTransferBytes: 32,
      maxActiveTransfers: 1,
      chunkBytes: 4,
    });
    const receiver = createBinaryTransferPeer(rightConnection, {
      maxTransferBytes: 32,
      maxActiveTransfers: 1,
      maxBufferedReceiveBytes: 8,
      chunkBytes: 4,
    });
    const controller = new AbortController();
    const transfer = sender.send(new Uint8Array(16), {
      signal: controller.signal,
      onProgress: () => controller.abort(),
    });
    await expect(transfer).rejects.toMatchObject({ code: "cancelled" });
    const boundedSender = createBinaryTransferPeer(leftConnection, {
      maxTransferBytes: 32,
      maxBufferedSendBytes: 8,
      chunkBytes: 4,
    });
    await expect(boundedSender.send(new Uint8Array(16))).rejects.toMatchObject({
      code: "send-buffer-full",
    });
    boundedSender.close();
    expect(() =>
      createBinaryTransferPeer(leftConnection, {
        maxTransferBytes: TRANSFER_HARD_MAX_BYTES + 1,
      }),
    ).toThrow(RangeError);
    sender.close();
    receiver.close();
    await leftConnection.disconnect();
  });

  it("rejects replayed completed transfer IDs without duplicate delivery", async () => {
    const [leftConnection, rightConnection] = createInProcessTransportPair();
    const frames: Uint8Array[] = [];
    const senderConnection = connectionWithSend(leftConnection, (frame) => {
      frames.push(frame.slice());
      return frame;
    });
    const sender = createBinaryTransferPeer(senderConnection, {
      chunkBytes: 4,
    });
    const receiver = createBinaryTransferPeer(rightConnection, {
      chunkBytes: 4,
    });
    let deliveries = 0;
    const errors: BinaryTransferError[] = [];
    let resolveDelivery: (() => void) | undefined;
    const delivered = new Promise<void>((resolve) => {
      resolveDelivery = resolve;
    });
    receiver.onTransfer(() => {
      deliveries += 1;
      resolveDelivery?.();
    });
    receiver.onError((error) => errors.push(error));
    await sender.send(new Uint8Array([8, 7, 6, 5]));
    await delivered;
    for (const frame of frames) await leftConnection.send(frame);
    await waitForError(errors, "duplicate-transfer");
    expect(deliveries).toBe(1);
    expect(errors.map(({ code }) => code)).toContain("duplicate-transfer");
    sender.close();
    receiver.close();
    await leftConnection.disconnect();
  });

  it("rejects invalid configured limits", () => {
    const [connection] = createInProcessTransportPair();
    expect(() =>
      createBinaryTransferPeer(connection, { chunkBytes: 65_536 }),
    ).toThrow(RangeError);
    expect(() =>
      createBinaryTransferPeer(connection, { maxActiveTransfers: 9 }),
    ).toThrow(RangeError);
  });

  it("removes transport listeners and pending receive data on close", async () => {
    const [leftConnection, rightConnection] = createInProcessTransportPair();
    let activeMessageListeners = 0;
    let activeStateListeners = 0;
    const tracked: TransportConnectionType = {
      get peerId() {
        return rightConnection.peerId;
      },
      get state() {
        return rightConnection.state;
      },
      get maxMessageBytes() {
        return rightConnection.maxMessageBytes ?? 0;
      },
      send: (frame) => rightConnection.send(frame),
      disconnect: (reason) => rightConnection.disconnect(reason),
      onMessage(handler) {
        activeMessageListeners += 1;
        const remove = rightConnection.onMessage(handler);
        return () => {
          activeMessageListeners -= 1;
          remove();
        };
      },
      onStateChange(handler) {
        activeStateListeners += 1;
        const remove = rightConnection.onStateChange(handler);
        return () => {
          activeStateListeners -= 1;
          remove();
        };
      },
    };
    const peer = createBinaryTransferPeer(tracked);
    expect(activeMessageListeners).toBe(1);
    expect(activeStateListeners).toBe(1);
    peer.close();
    expect(activeMessageListeners).toBe(0);
    expect(activeStateListeners).toBe(0);
    await leftConnection.disconnect();
  });
});
