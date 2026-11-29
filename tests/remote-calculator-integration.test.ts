import { describe, expect, it } from "vitest";
import { createPeerEventHubCore } from "../src/events-core.js";
import type { AuthenticatedPeerSession } from "../src/pairing.js";
import { type RpcError, createRpcPeerCore } from "../src/rpc.js";
import { createInProcessTransportPair } from "../src/transport.js";
import { createResourceBudgetContext } from "../src/resource-budget.js";

const capabilities = ["calculator.events", "calculator.invoke"];

function testSession(fingerprint: string): AuthenticatedPeerSession {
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

describe("Remote Calculator deterministic integration", () => {
  it("rechecks authorization after budget accounting and releases the reservation", async () => {
    const baseBudget = createResourceBudgetContext({
      maxActiveRpcRequests: 1,
      maxActiveRpcRequestsPerIdentity: 1,
    });
    let authorized = true;
    const ownerSession = testSession("identity:guest");
    const changingSession: AuthenticatedPeerSession = {
      ...ownerSession,
      assertAuthorized(capability) {
        if (!authorized) throw new Error("revoked");
        ownerSession.assertAuthorized(capability);
      },
    };
    const budget = {
      ...baseBudget,
      consumeRequest(identity: string) {
        baseBudget.consumeRequest(identity);
        authorized = false;
      },
    };
    const [left, right] = createInProcessTransportPair();
    const owner = createRpcPeerCore(left, changingSession, {
      resourceBudget: budget,
    });
    const guest = createRpcPeerCore(right, testSession("identity:owner"));
    let dispatches = 0;
    owner.registerMethod("budget.revoked", "calculator.invoke", () => {
      dispatches += 1;
      return null;
    });
    await expect(
      guest.call("budget.revoked", null, { capability: "calculator.invoke" }),
    ).rejects.toMatchObject({
      remoteCode: "not-authorized",
      outcome: "not-started",
    });
    expect(dispatches).toBe(0);
    const release = baseBudget.acquireRpc("identity:guest", "active");
    release();
    owner.close();
    guest.close();
    baseBudget.close();
    await left.disconnect();
  });

  it("releases shared RPC reservations after handler failure and cooperative cancellation", async () => {
    const budget = createResourceBudgetContext({
      maxActiveRpcRequests: 1,
      maxActiveRpcRequestsPerIdentity: 1,
      maxRequestsPerMinute: 600,
      requestBurst: 10,
    });
    const [ownerConnection, guestConnection] = createInProcessTransportPair();
    const ownerRpc = createRpcPeerCore(
      ownerConnection,
      testSession("identity:guest"),
      { resourceBudget: budget },
    );
    const guestRpc = createRpcPeerCore(
      guestConnection,
      testSession("identity:owner"),
    );
    ownerRpc.registerMethod("budget.throw", "calculator.invoke", () => {
      throw new Error("expected handler failure");
    });
    await expect(
      guestRpc.call("budget.throw", null, { capability: "calculator.invoke" }),
    ).rejects.toMatchObject({ remoteCode: "handler-failed" });

    let startedResolve: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      startedResolve = resolve;
    });
    let canceledResolve: () => void = () => {};
    const canceled = new Promise<void>((resolve) => {
      canceledResolve = resolve;
    });
    ownerRpc.registerMethod(
      "budget.cancel",
      "calculator.invoke",
      async (_payload, context) => {
        startedResolve();
        await new Promise<void>((resolve) => {
          if (context.signal.aborted) return resolve();
          context.signal.addEventListener("abort", () => resolve(), {
            once: true,
          });
        });
        canceledResolve();
        throw new Error("cooperatively canceled");
      },
    );
    const controller = new AbortController();
    const canceledCall = guestRpc.call("budget.cancel", null, {
      capability: "calculator.invoke",
      signal: controller.signal,
    });
    await started;
    controller.abort();
    await expect(canceledCall).rejects.toMatchObject({ code: "aborted" });
    await canceled;

    let dispatches = 0;
    ownerRpc.registerMethod("budget.after-cleanup", "calculator.invoke", () => {
      dispatches += 1;
      return "released";
    });
    await expect(
      guestRpc.call("budget.after-cleanup", null, {
        capability: "calculator.invoke",
      }),
    ).resolves.toBe("released");
    expect(dispatches).toBe(1);

    ownerRpc.close();
    guestRpc.close();
    budget.close();
    await Promise.all([
      ownerConnection.disconnect(),
      guestConnection.disconnect(),
    ]);
  });

  it("enforces a shared runtime RPC cap and releases it after completion", async () => {
    const budget = createResourceBudgetContext({
      maxActiveRpcRequests: 1,
      maxActiveRpcRequestsPerIdentity: 1,
    });
    const [ownerConnectionA, guestConnectionA] = createInProcessTransportPair();
    const [ownerConnectionB, guestConnectionB] = createInProcessTransportPair();
    const ownerA = createRpcPeerCore(
      ownerConnectionA,
      testSession("identity:guest-a"),
      { resourceBudget: budget },
    );
    const ownerB = createRpcPeerCore(
      ownerConnectionB,
      testSession("identity:guest-b"),
      { resourceBudget: budget },
    );
    const guestA = createRpcPeerCore(
      guestConnectionA,
      testSession("identity:owner-a"),
    );
    const guestB = createRpcPeerCore(
      guestConnectionB,
      testSession("identity:owner-b"),
    );
    let startedResolve: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      startedResolve = resolve;
    });
    let finishResolve: () => void = () => {};
    const finish = new Promise<void>((resolve) => {
      finishResolve = resolve;
    });
    let secondDispatches = 0;
    ownerA.registerMethod("budget.hold", "calculator.invoke", async () => {
      startedResolve();
      await finish;
      return "finished";
    });
    ownerB.registerMethod("budget.hold", "calculator.invoke", () => {
      secondDispatches += 1;
      return "accepted";
    });

    const firstCall = guestA.call("budget.hold", null, {
      capability: "calculator.invoke",
    });
    await started;
    await expect(
      guestB.call("budget.hold", null, {
        capability: "calculator.invoke",
      }),
    ).rejects.toMatchObject({ remoteCode: "resource-exhausted" });
    expect(secondDispatches).toBe(0);

    finishResolve();
    await expect(firstCall).resolves.toBe("finished");
    await expect(
      guestB.call("budget.hold", null, {
        capability: "calculator.invoke",
      }),
    ).resolves.toBe("accepted");
    expect(secondDispatches).toBe(1);

    ownerA.close();
    ownerB.close();
    guestA.close();
    guestB.close();
    budget.close();
    await Promise.all([
      ownerConnectionA.disconnect(),
      guestConnectionA.disconnect(),
      ownerConnectionB.disconnect(),
      guestConnectionB.disconnect(),
    ]);
  });

  it("does not echo a handler exception or RPC payload in the remote error", async () => {
    const [ownerConnection, guestConnection] = createInProcessTransportPair();
    const ownerRpc = createRpcPeerCore(
      ownerConnection,
      testSession("identity:guest"),
    );
    const guestRpc = createRpcPeerCore(
      guestConnection,
      testSession("identity:owner"),
    );
    const sentinel = "synthetic-secret-rpc-payload-4d91";
    ownerRpc.registerMethod("calculator.failure", "calculator.invoke", () => {
      throw new Error(sentinel);
    });

    let thrown: unknown;
    try {
      await guestRpc.call(
        "calculator.failure",
        { userSupplied: sentinel },
        { capability: "calculator.invoke" },
      );
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toMatchObject({
      code: "remote-error",
      remoteCode: "handler-failed",
      message: "Remote handler failed",
      outcome: "completed",
    });
    expect(String(thrown)).not.toContain(sentinel);

    ownerRpc.close();
    guestRpc.close();
    await Promise.all([
      ownerConnection.disconnect(),
      guestConnection.disconnect(),
    ]);
  });

  it("propagates caller cancellation to an async handler without retry or rollback", async () => {
    const [ownerConnection, guestConnection] = createInProcessTransportPair();
    const ownerSession = testSession("identity:guest");
    const guestSession = testSession("identity:owner");
    const ownerRpc = createRpcPeerCore(ownerConnection, ownerSession);
    const guestRpc = createRpcPeerCore(guestConnection, guestSession);
    let startedResolve: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      startedResolve = resolve;
    });
    let settledResolve: () => void = () => {};
    const settled = new Promise<void>((resolve) => {
      settledResolve = resolve;
    });
    let handlerSignalAborted = false;
    let sideEffects = 0;

    ownerRpc.registerMethod(
      "calculator.cancel",
      "calculator.invoke",
      async (_payload, context) => {
        startedResolve();
        sideEffects += 1;
        await new Promise<void>((resolve) => {
          if (context.signal.aborted) {
            resolve();
            return;
          }
          context.signal.addEventListener("abort", () => resolve(), {
            once: true,
          });
        });
        handlerSignalAborted = context.signal.aborted;
        settledResolve();
        throw new Error("cooperative cancellation");
      },
    );

    const controller = new AbortController();
    const call = guestRpc.call("calculator.cancel", null, {
      capability: "calculator.invoke",
      signal: controller.signal,
    });
    await started;
    controller.abort();

    await expect(call).rejects.toMatchObject({
      code: "aborted",
      outcome: "unknown",
    });
    await settled;
    expect(handlerSignalAborted).toBe(true);
    // The handler performed a side effect before observing cancellation. InfraZero
    // does not claim to reverse it or make retry safe.
    expect(sideEffects).toBe(1);

    ownerRpc.close();
    guestRpc.close();
    await Promise.all([
      ownerConnection.disconnect(),
      guestConnection.disconnect(),
    ]);
  });

  it("uses dispatch as the authorization point for async work and denies later calls", async () => {
    const [ownerConnection, guestConnection] = createInProcessTransportPair();
    let ownerState: AuthenticatedPeerSession["state"] = "authorized";
    const ownerSession: AuthenticatedPeerSession = {
      remoteIdentityFingerprint: "identity:guest",
      capabilities,
      get state() {
        return ownerState;
      },
      isAuthorized(capability) {
        return ownerState === "authorized" && capabilities.includes(capability);
      },
      assertAuthorized(capability) {
        if (!this.isAuthorized(capability)) throw new Error("not authorized");
      },
      close: async () => {},
    };
    const guestSession = testSession("identity:owner");
    const ownerRpc = createRpcPeerCore(ownerConnection, ownerSession);
    const guestRpc = createRpcPeerCore(guestConnection, guestSession);
    let startedResolve: () => void = () => {};
    const started = new Promise<void>((resolve) => {
      startedResolve = resolve;
    });
    let finishResolve: () => void = () => {};
    const finish = new Promise<void>((resolve) => {
      finishResolve = resolve;
    });
    let dispatches = 0;
    let sideEffects = 0;

    ownerRpc.registerMethod(
      "calculator.long",
      "calculator.invoke",
      async () => {
        dispatches += 1;
        sideEffects += 1;
        startedResolve();
        await finish;
        return "already-dispatched";
      },
    );

    const inFlight = guestRpc.call("calculator.long", null, {
      capability: "calculator.invoke",
    });
    await started;
    ownerState = "revoked";

    await expect(
      guestRpc.call("calculator.long", null, {
        capability: "calculator.invoke",
      }),
    ).rejects.toMatchObject({
      code: "remote-error",
      remoteCode: "not-authorized",
      outcome: "not-started",
    } satisfies Partial<RpcError>);
    expect(dispatches).toBe(1);

    finishResolve();
    await expect(inFlight).resolves.toBe("already-dispatched");
    expect(sideEffects).toBe(1);

    ownerRpc.close();
    guestRpc.close();
    await Promise.all([
      ownerConnection.disconnect(),
      guestConnection.disconnect(),
    ]);
  });

  it("returns an RPC result and event, and rejects an out-of-scope method", async () => {
    const [ownerConnection, guestConnection] = createInProcessTransportPair();
    const ownerSession = testSession("identity:guest");
    const guestSession = testSession("identity:owner");
    const isTestSession = (
      _connection: typeof ownerConnection,
      value: unknown,
    ): value is AuthenticatedPeerSession =>
      typeof value === "object" && value !== null;
    const ownerEvents = createPeerEventHubCore({}, isTestSession);
    const guestEvents = createPeerEventHubCore({}, isTestSession);
    ownerEvents.addPeer(ownerConnection, ownerSession);
    guestEvents.addPeer(guestConnection, guestSession);
    const ownerRpc = createRpcPeerCore(ownerConnection, ownerSession);
    const guestRpc = createRpcPeerCore(guestConnection, guestSession);

    let executions = 0;
    let protectedExecutions = 0;
    let resolveEvent: (payload: unknown) => void = () => {};
    const receivedEvent = new Promise<unknown>((resolve) => {
      resolveEvent = resolve;
    });
    guestEvents.subscribe(
      "calculator.result",
      "calculator.events",
      (payload) => {
        resolveEvent(payload);
      },
    );
    ownerRpc.registerMethod(
      "calculator.add",
      "calculator.invoke",
      async (payload) => {
        if (
          !payload ||
          typeof payload !== "object" ||
          Array.isArray(payload) ||
          payload instanceof Uint8Array
        )
          throw new TypeError("Expected calculator operands");
        const calculatorInput = payload as {
          readonly [key: string]: import("../src/protocol.js").ProtocolValue;
        };
        const left = calculatorInput.left;
        const right = calculatorInput.right;
        if (typeof left !== "number" || typeof right !== "number")
          throw new TypeError("Expected numeric calculator operands");
        const result = left + right;
        executions += 1;
        await ownerEvents.broadcast(
          "calculator.result",
          { left, right, result },
          { capability: "calculator.events" },
        );
        return { left, right, result };
      },
    );
    ownerRpc.registerMethod("calculator.admin", "calculator.admin", () => {
      protectedExecutions += 1;
      return "should not execute";
    });

    await expect(
      guestRpc.call(
        "calculator.add",
        { left: 20, right: 22 },
        { capability: "calculator.invoke" },
      ),
    ).resolves.toEqual({ left: 20, right: 22, result: 42 });
    await expect(receivedEvent).resolves.toEqual({
      left: 20,
      right: 22,
      result: 42,
    });
    await expect(
      guestRpc.call("calculator.admin", null, {
        capability: "calculator.invoke",
      }),
    ).rejects.toMatchObject({
      name: "RpcError",
      code: "remote-error",
      remoteCode: "not-authorized",
      outcome: "not-started",
    } satisfies Partial<RpcError>);
    expect(executions).toBe(1);
    expect(protectedExecutions).toBe(0);

    ownerRpc.close();
    guestRpc.close();
    ownerEvents.close();
    guestEvents.close();
    await Promise.all([
      ownerConnection.disconnect(),
      guestConnection.disconnect(),
    ]);
  });
});
