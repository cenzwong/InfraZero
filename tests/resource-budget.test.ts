import { describe, expect, it } from "vitest";
import {
  createInProcessTransportPair,
  createResourceBudgetContext,
  ResourceBudgetError,
} from "../src/index.js";

describe("runtime-local resource budget context", () => {
  it("bounds unauthenticated and aggregate connections and releases on disconnect", async () => {
    const context = createResourceBudgetContext({
      maxActiveConnections: 1,
      maxUnauthenticatedConnections: 1,
    });
    const [first] = createInProcessTransportPair();
    const [second] = createInProcessTransportPair();
    context.reserveConnection(first);
    expect(() => context.reserveConnection(second)).toThrow(
      ResourceBudgetError,
    );

    await first.disconnect();
    expect(() => context.reserveConnection(second)).not.toThrow();
    context.close();
    await second.disconnect();
  });

  it("releases a provisional reservation if listener registration fails", async () => {
    const context = createResourceBudgetContext({
      maxActiveConnections: 1,
      maxUnauthenticatedConnections: 1,
    });
    const [base] = createInProcessTransportPair();
    const broken = {
      peerId: base.peerId,
      state: base.state,
      send: base.send.bind(base),
      disconnect: base.disconnect.bind(base),
      onMessage: base.onMessage.bind(base),
      onStateChange: () => {
        throw new Error("listener registration failed");
      },
    };
    expect(() => context.reserveConnection(broken)).toThrow(
      "listener registration failed",
    );
    expect(() => context.reserveConnection(base)).not.toThrow();
    await base.disconnect();
    context.close();
  });

  it("enforces verified identity connection limits and cleans reservations", async () => {
    const context = createResourceBudgetContext({
      maxActiveConnections: 4,
      maxUnauthenticatedConnections: 4,
      maxConnectionsPerIdentity: 1,
    });
    const [first] = createInProcessTransportPair();
    const [second] = createInProcessTransportPair();
    context.reserveConnection(first);
    context.bindConnectionIdentity(first, "verified:peer");
    context.reserveConnection(second);
    expect(() =>
      context.bindConnectionIdentity(second, "verified:peer"),
    ).toThrow(ResourceBudgetError);
    await first.disconnect();
    context.reserveConnection(second);
    context.bindConnectionIdentity(second, "verified:peer");
    context.close();
    await second.disconnect();
  });

  it("shares RPC capacity and request rate across connections by identity", () => {
    const context = createResourceBudgetContext({
      maxActiveRpcRequests: 1,
      maxActiveRpcRequestsPerIdentity: 1,
      maxRequestsPerMinute: 1,
      requestBurst: 1,
    });
    const release = context.acquireRpc("verified:peer", "active");
    expect(() => context.acquireRpc("verified:peer", "active")).toThrow(
      ResourceBudgetError,
    );
    release();
    const releaseAgain = context.acquireRpc("verified:peer", "active");
    context.consumeRequest("verified:peer");
    expect(() => context.consumeRequest("verified:peer")).toThrow(
      ResourceBudgetError,
    );
    releaseAgain();
    context.close();
  });

  it("does not expose identity data in an exhaustion error", () => {
    const context = createResourceBudgetContext({
      maxActiveTransfers: 1,
      maxActiveTransfersPerIdentity: 1,
    });
    const identity = "synthetic-identity-secret-94ba";
    const release = context.acquireTransfer(identity, 1, "send");
    try {
      context.acquireTransfer(identity, 1, "send");
      throw new Error("expected exhaustion");
    } catch (error) {
      expect(error).toBeInstanceOf(ResourceBudgetError);
      expect(String(error)).not.toContain(identity);
    } finally {
      release();
      context.close();
    }
  });

  it("bounds aggregate RPC frame bytes and pending calls", () => {
    const context = createResourceBudgetContext({
      maxPendingRpcCalls: 2,
      maxPendingRpcCallsPerIdentity: 2,
      maxBufferedRpcBytes: 5,
    });
    const release = context.acquireRpc("verified:peer", "pending", 5);
    expect(() => context.acquireRpc("verified:peer", "pending", 1)).toThrow(
      ResourceBudgetError,
    );
    release();
    const releaseAgain = context.acquireRpc("verified:peer", "pending", 5);
    releaseAgain();
    context.close();
  });

  it("isolates separate contexts and releases transfer accounting idempotently", () => {
    const options = {
      maxActiveTransfers: 1,
      maxActiveTransfersPerIdentity: 1,
      maxBufferedTransferBytes: 4,
    };
    const first = createResourceBudgetContext(options);
    const second = createResourceBudgetContext(options);
    const release = first.acquireTransfer("verified:peer", 4, "send");
    expect(() => first.acquireTransfer("verified:peer", 1, "send")).toThrow(
      ResourceBudgetError,
    );
    const releaseSecond = second.acquireTransfer("verified:peer", 4, "send");
    release();
    release();
    const releaseAgain = first.acquireTransfer("verified:peer", 4, "send");
    releaseAgain();
    releaseSecond();
    first.close();
    second.close();
  });

  it("rejects limits above hard ceilings and new work after close", () => {
    expect(() =>
      createResourceBudgetContext({ maxActiveConnections: 257 }),
    ).toThrow(RangeError);
    const context = createResourceBudgetContext();
    context.close();
    expect(() => context.consumeRequest("verified:peer")).toThrow(
      ResourceBudgetError,
    );
  });

  it("bounds identity churn and evicts idle token buckets", async () => {
    const context = createResourceBudgetContext({
      maxTrackedIdentities: 1,
      identityIdleMs: 1,
      maxRequestsPerMinute: 1,
      requestBurst: 1,
    });
    context.consumeRequest("identity:first");
    expect(() => context.consumeRequest("identity:second")).toThrow(
      ResourceBudgetError,
    );
    await new Promise((resolve) => setTimeout(resolve, 2));
    expect(() => context.consumeRequest("identity:second")).not.toThrow();
    context.close();
  });

  it("reuses connection capacity across repeated identity-associated disconnects", async () => {
    const context = createResourceBudgetContext({
      maxActiveConnections: 1,
      maxUnauthenticatedConnections: 1,
      maxConnectionsPerIdentity: 1,
      maxTrackedIdentities: 1,
    });
    for (let i = 0; i < 1000; i += 1) {
      const [connection] = createInProcessTransportPair();
      context.reserveConnection(connection);
      context.bindConnectionIdentity(connection, "verified:peer");
      await connection.disconnect();
    }
    const [last] = createInProcessTransportPair();
    expect(() => context.reserveConnection(last)).not.toThrow();
    await last.disconnect();
    context.close();
  });
});
