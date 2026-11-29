import { describe, expect, it, vi } from "vitest";
import { createInProcessTransportPair } from "../src/transport.js";
import { createResourceBudgetContext } from "../src/resource-budget.js";
import { createBinaryTransferPeer } from "../src/transfer.js";
import type { AuthenticatedPeerSession } from "../src/pairing.js";
import type { TransportConnection } from "../src/transport.js";

// Authentication is exercised by the real browser harness; these tests isolate
// transfer accounting and must not be interpreted as pairing evidence.
vi.mock("../src/pairing.js", () => ({
  isAuthenticatedPeerSessionForConnection: () => true,
}));

const session = {
  state: "authorized",
  remoteIdentityFingerprint: "verified-test-peer",
} as AuthenticatedPeerSession;

function budget() {
  return createResourceBudgetContext({
    maxActiveTransfers: 1,
    maxActiveTransfersPerIdentity: 1,
    maxBufferedTransferBytes: 32,
  });
}

function proveAvailable(
  context: ReturnType<typeof budget>,
  direction: "send" | "receive",
) {
  const release = context.acquireTransfer(
    session.remoteIdentityFingerprint,
    32,
    direction,
  );
  release();
}

function withSend(
  connection: TransportConnection,
  send: TransportConnection["send"],
): TransportConnection {
  return {
    peerId: connection.peerId,
    get state() {
      return connection.state;
    },
    ...(connection.maxMessageBytes === undefined
      ? {}
      : { maxMessageBytes: connection.maxMessageBytes }),
    send,
    disconnect: connection.disconnect.bind(connection),
    onMessage: connection.onMessage.bind(connection),
    onStateChange: connection.onStateChange.bind(connection),
  };
}

describe("budgeted transfer facade cleanup", () => {
  it("releases send and receive reservations after successful delivery", async () => {
    const [left, right] = createInProcessTransportPair();
    const sendBudget = budget();
    const receiveBudget = budget();
    const sender = createBinaryTransferPeer(left, {
      resourceBudget: sendBudget,
      session,
    });
    const receiver = createBinaryTransferPeer(right, {
      resourceBudget: receiveBudget,
      session,
    });
    const received = new Promise<Uint8Array>((resolve) =>
      receiver.onTransfer(({ bytes }) => resolve(bytes)),
    );
    await sender.send(new Uint8Array([1, 2, 3]));
    expect(await received).toEqual(new Uint8Array([1, 2, 3]));
    proveAvailable(sendBudget, "send");
    proveAvailable(receiveBudget, "receive");
    sender.close();
    receiver.close();
    sendBudget.close();
    receiveBudget.close();
    await left.disconnect();
  });

  it("releases the sender reservation after pre-abort, cancellation and transport rejection", async () => {
    const [left] = createInProcessTransportPair();
    const context = budget();
    const rejecting = withSend(left, async () => {
      throw new Error("synthetic transport failure");
    });
    const peer = createBinaryTransferPeer(rejecting, {
      resourceBudget: context,
      session,
    });
    const cancelled = new AbortController();
    cancelled.abort();
    await expect(
      peer.send(new Uint8Array([1]), { signal: cancelled.signal }),
    ).rejects.toMatchObject({ code: "cancelled" });
    proveAvailable(context, "send");
    await expect(peer.send(new Uint8Array([1]))).rejects.toMatchObject({
      code: "send-failed",
    });
    proveAvailable(context, "send");
    peer.close();
    context.close();
    await left.disconnect();
  });

  it("releases the send reservation if transfer ID generation fails", async () => {
    const [left] = createInProcessTransportPair();
    const context = budget();
    const peer = createBinaryTransferPeer(left, {
      resourceBudget: context,
      session,
    });
    const random = vi
      .spyOn(crypto, "getRandomValues")
      .mockImplementation(() => {
        throw new Error("synthetic random source failure");
      });
    try {
      await expect(peer.send(new Uint8Array([1]))).rejects.toMatchObject({
        code: "send-failed",
      });
      proveAvailable(context, "send");
    } finally {
      random.mockRestore();
      peer.close();
      context.close();
      await left.disconnect();
    }
  });

  it("releases the receiver reservation on timeout and facade close", async () => {
    const [left, right] = createInProcessTransportPair();
    const receiveBudget = budget();
    // Suppress END so the receiver retains its reservation until timeout/close.
    const dropEnd = withSend(left, (frame) =>
      frame[4] === 3 ? Promise.resolve() : left.send(frame),
    );
    const sender = createBinaryTransferPeer(dropEnd);
    let receiver = createBinaryTransferPeer(right, {
      resourceBudget: receiveBudget,
      session,
      receiveTimeoutMs: 20,
    });
    const timedOut = new Promise<string>((resolve) =>
      receiver.onError((error) => resolve(error.code)),
    );
    await sender.send(new Uint8Array([1, 2]));
    expect(() =>
      receiveBudget.acquireTransfer(
        session.remoteIdentityFingerprint,
        1,
        "receive",
      ),
    ).toThrow();
    expect(await timedOut).toBe("receive-timeout");
    proveAvailable(receiveBudget, "receive");
    receiver.close();
    receiver = createBinaryTransferPeer(right, {
      resourceBudget: receiveBudget,
      session,
      receiveTimeoutMs: 10000,
    });
    await sender.send(new Uint8Array([3, 4]));
    expect(() =>
      receiveBudget.acquireTransfer(
        session.remoteIdentityFingerprint,
        1,
        "receive",
      ),
    ).toThrow();
    receiver.close();
    proveAvailable(receiveBudget, "receive");
    sender.close();
    receiveBudget.close();
    await left.disconnect();
  });

  it("releases a partial receive reservation on transport disconnect", async () => {
    const [left, right] = createInProcessTransportPair();
    const context = budget();
    const dropEnd = withSend(left, (frame) =>
      frame[4] === 3 ? Promise.resolve() : left.send(frame),
    );
    const sender = createBinaryTransferPeer(dropEnd);
    const receiver = createBinaryTransferPeer(right, {
      resourceBudget: context,
      session,
      receiveTimeoutMs: 10000,
    });
    await sender.send(new Uint8Array([1, 2]));
    expect(() =>
      context.acquireTransfer(session.remoteIdentityFingerprint, 1, "receive"),
    ).toThrow();
    await left.disconnect();
    proveAvailable(context, "receive");
    sender.close();
    receiver.close();
    context.close();
  });

  it("releases an active send when closed and after caller cancellation", async () => {
    const [left] = createInProcessTransportPair();
    const context = budget();
    let releaseSend: (() => void) | undefined;
    const delayed = withSend(left, (frame) =>
      frame[4] === 4
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            releaseSend = resolve;
          }),
    );
    let peer = createBinaryTransferPeer(delayed, {
      resourceBudget: context,
      session,
    });
    const active = peer.send(new Uint8Array([1]));
    await vi.waitFor(() => expect(releaseSend).toBeDefined());
    peer.close();
    proveAvailable(context, "send");
    releaseSend?.();
    await expect(active).rejects.toMatchObject({ code: "cancelled" });
    peer = createBinaryTransferPeer(left, {
      resourceBudget: context,
      session,
      chunkBytes: 1,
    });
    const controller = new AbortController();
    await expect(
      peer.send(new Uint8Array([1, 2]), {
        signal: controller.signal,
        onProgress: () => controller.abort(),
      }),
    ).rejects.toMatchObject({ code: "cancelled" });
    proveAvailable(context, "send");
    peer.close();
    context.close();
    await left.disconnect();
  });
});
