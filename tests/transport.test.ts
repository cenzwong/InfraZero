import { describe, expect, it, vi } from "vitest";
import { createInProcessTransportPair, TransportError } from "../src/index.js";

describe("in-process transport pair", () => {
  it("delivers owned byte copies to each handler in send order", async () => {
    const [sender, receiver] = createInProcessTransportPair();
    const firstHandlerMessages: number[][] = [];
    const secondHandlerMessages: number[][] = [];
    receiver.onMessage((message) => {
      firstHandlerMessages.push([...message]);
      message[0] = 99;
    });
    receiver.onMessage((message) => secondHandlerMessages.push([...message]));

    const first = Uint8Array.from([1, 2]);
    const firstSend = sender.send(first);
    first[0] = 88;
    await firstSend;
    await sender.send(Uint8Array.from([3]));

    expect(sender.peerId).toBe("in-process:peer-b");
    expect(receiver.peerId).toBe("in-process:peer-a");
    expect(sender.maxMessageBytes).toBe(64 * 1024);
    expect(firstHandlerMessages).toEqual([[1, 2], [3]]);
    expect(secondHandlerMessages).toEqual([[1, 2], [3]]);
    await sender.disconnect();
  });

  it("enforces the configured byte limit including its boundary", async () => {
    const [sender, receiver] = createInProcessTransportPair(2);
    expect(sender.maxMessageBytes).toBe(2);
    const listener = vi.fn();
    receiver.onMessage(listener);

    await expect(sender.send(Uint8Array.from([1, 2]))).resolves.toBeUndefined();
    await expect(sender.send(Uint8Array.from([1, 2, 3]))).rejects.toMatchObject(
      {
        name: "TransportError",
        code: "message-too-large",
      } satisfies Partial<TransportError>,
    );
    expect(listener).toHaveBeenCalledTimes(1);
    await sender.disconnect();
  });

  it("rejects invalid limits", () => {
    expect(() => createInProcessTransportPair(0)).toThrow(RangeError);
    expect(() =>
      createInProcessTransportPair(Number.POSITIVE_INFINITY),
    ).toThrow(RangeError);
    expect(() =>
      createInProcessTransportPair(Number.MAX_SAFE_INTEGER + 1),
    ).toThrow(RangeError);
  });

  it("notifies both peers once and disconnects idempotently", async () => {
    const [first, second] = createInProcessTransportPair();
    const firstState = vi.fn();
    const secondState = vi.fn();
    first.onStateChange(firstState);
    second.onStateChange(secondState);

    await first.disconnect("local test complete");
    await first.disconnect("duplicate disconnect");

    expect(first.state).toBe("disconnected");
    expect(second.state).toBe("disconnected");
    expect(firstState).toHaveBeenCalledExactlyOnceWith({
      state: "disconnected",
      reason: "local test complete",
    });
    expect(secondState).toHaveBeenCalledExactlyOnceWith({
      state: "disconnected",
      reason: "local test complete",
    });
    await expect(first.send(Uint8Array.from([1]))).rejects.toMatchObject({
      name: "TransportError",
      code: "not-connected",
    });
    await expect(second.send(Uint8Array.from([1]))).rejects.toBeInstanceOf(
      TransportError,
    );
  });

  it("unsubscribes message and state handlers", async () => {
    const [sender, receiver] = createInProcessTransportPair();
    const onMessage = vi.fn();
    const onState = vi.fn();
    const unsubscribeMessage = receiver.onMessage(onMessage);
    const unsubscribeState = receiver.onStateChange(onState);

    unsubscribeMessage();
    unsubscribeMessage();
    unsubscribeState();
    unsubscribeState();
    await sender.send(Uint8Array.from([1]));
    await sender.disconnect();

    expect(onMessage).not.toHaveBeenCalled();
    expect(onState).not.toHaveBeenCalled();
    expect(receiver.state).toBe("disconnected");
  });

  it("clears subscriptions after terminal state", async () => {
    const [sender, receiver] = createInProcessTransportPair();
    const onMessage = vi.fn();
    const onState = vi.fn();
    await sender.disconnect("closed");

    receiver.onMessage(onMessage);
    receiver.onStateChange(onState);

    expect(onMessage).not.toHaveBeenCalled();
    expect(onState).not.toHaveBeenCalled();
  });
});
