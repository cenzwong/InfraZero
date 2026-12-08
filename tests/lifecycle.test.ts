import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createConnectionLifecycle,
  createInProcessTransportPair,
} from "../src/index.js";
import type { ConnectionLifecycleError } from "../src/index.js";
import type { TransportConnection } from "../src/index.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("connection lifecycle", () => {
  it("exposes deterministic states and explicitly reconnects after transport loss", async () => {
    vi.useFakeTimers();
    let attempts = 0;
    const changes: string[] = [];
    const lifecycle = createConnectionLifecycle(
      async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("temporary connect failure");
        return createInProcessTransportPair()[0];
      },
      { maxAttempts: 2, retryDelayMs: 10, maxRetryDelayMs: 10 },
    );
    lifecycle.onStateChange(({ state }) => changes.push(state));
    const ready = lifecycle.ready;
    await vi.advanceTimersByTimeAsync(10);
    const firstConnection = await ready;

    expect(lifecycle.state).toBe("connected");
    expect(lifecycle.connection).toBe(firstConnection);
    expect(vi.getTimerCount()).toBe(0);
    await firstConnection.disconnect("test interruption");
    expect(lifecycle.state).toBe("failed");
    expect(vi.getTimerCount()).toBe(0);

    const recoveredConnection = await lifecycle.reconnect();
    expect(attempts).toBe(3);
    expect(recoveredConnection.state).toBe("connected");
    expect(changes).toEqual([
      "connecting",
      "connected",
      "failed",
      "connecting",
      "connected",
    ]);
    await lifecycle.close();
    expect(lifecycle.state).toBe("closed");
  });

  it("times out and disposes a transport that resolves after the deadline", async () => {
    vi.useFakeTimers();
    let resolveLate:
      | ((
          connection: ReturnType<typeof createInProcessTransportPair>[0],
        ) => void)
      | undefined;
    const lifecycle = createConnectionLifecycle(
      () =>
        new Promise((resolve) => {
          resolveLate = resolve;
        }),
      { maxAttempts: 1, connectTimeoutMs: 100 },
    );
    const outcome = lifecycle.ready.catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(100);
    const error = await outcome;
    expect(error).toMatchObject<Partial<ConnectionLifecycleError>>({
      name: "ConnectionLifecycleError",
      code: "attempt-timeout",
      attempts: 1,
    });
    expect(lifecycle.state).toBe("failed");

    const [lateConnection] = createInProcessTransportPair();
    resolveLate?.(lateConnection);
    await Promise.resolve();
    await Promise.resolve();
    expect(lateConnection.state).toBe("disconnected");
  });

  it("propagates abort into the attempt and rejects the initial ready promise", async () => {
    const controller = new AbortController();
    let attemptSignal: AbortSignal | undefined;
    const lifecycle = createConnectionLifecycle(
      (_signal) => {
        attemptSignal = _signal;
        return new Promise(() => {});
      },
      { signal: controller.signal, maxAttempts: 1 },
    );
    const outcome = lifecycle.ready.catch((error: unknown) => error);

    controller.abort();
    expect(await outcome).toMatchObject({
      name: "ConnectionLifecycleError",
      code: "aborted",
      attempts: 1,
    });
    expect(attemptSignal?.aborted).toBe(true);
    expect(lifecycle.state).toBe("failed");
  });

  it("aborts an active attempt on close and disposes its late connection", async () => {
    let resolveLate:
      | ((
          connection: ReturnType<typeof createInProcessTransportPair>[0],
        ) => void)
      | undefined;
    let attemptSignal: AbortSignal | undefined;
    const lifecycle = createConnectionLifecycle(
      (signal) => {
        attemptSignal = signal;
        return new Promise((resolve) => {
          resolveLate = resolve;
        });
      },
      { maxAttempts: 1 },
    );
    const readyOutcome = lifecycle.ready.catch((error: unknown) => error);

    await Promise.resolve();
    await lifecycle.close("cancel attempt");
    expect(await readyOutcome).toMatchObject({ code: "closed" });
    expect(attemptSignal?.aborted).toBe(true);

    const [lateConnection] = createInProcessTransportPair();
    resolveLate?.(lateConnection);
    await Promise.resolve();
    await Promise.resolve();
    expect(lateConnection.state).toBe("disconnected");
    expect(lifecycle.state).toBe("closed");
  });

  it("closes idempotently and disposes the active transport once", async () => {
    const [baseConnection] = createInProcessTransportPair();
    let transportUnsubscribes = 0;
    const connection: TransportConnection = {
      peerId: baseConnection.peerId,
      ...(baseConnection.maxMessageBytes !== undefined
        ? { maxMessageBytes: baseConnection.maxMessageBytes }
        : {}),
      get state() {
        return baseConnection.state;
      },
      send: baseConnection.send.bind(baseConnection),
      disconnect: baseConnection.disconnect.bind(baseConnection),
      onMessage: baseConnection.onMessage.bind(baseConnection),
      onStateChange(handler) {
        const unsubscribe = baseConnection.onStateChange(handler);
        return () => {
          transportUnsubscribes += 1;
          unsubscribe();
        };
      },
    };
    const lifecycle = createConnectionLifecycle(async () => connection, {
      maxAttempts: 1,
    });
    await lifecycle.ready;
    const changes: string[] = [];
    lifecycle.onStateChange(({ state }) => changes.push(state));

    await lifecycle.close("user closed");
    await lifecycle.close("repeat close");

    expect(lifecycle.state).toBe("closed");
    expect(connection.state).toBe("disconnected");
    expect(transportUnsubscribes).toBe(1);
    expect(changes).toEqual(["closing", "closed"]);
  });

  it("bounds failed reconnect attempts and never retries after success automatically", async () => {
    vi.useFakeTimers();
    let attempts = 0;
    const lifecycle = createConnectionLifecycle(
      async () => {
        attempts += 1;
        throw new Error("offline");
      },
      { maxAttempts: 2, retryDelayMs: 5, maxRetryDelayMs: 5 },
    );
    const outcome = lifecycle.ready.catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(5);

    expect(await outcome).toMatchObject({
      code: "attempt-failed",
      attempts: 2,
    });
    expect(attempts).toBe(2);
    expect(lifecycle.state).toBe("failed");

    const reconnectOutcome = lifecycle
      .reconnect()
      .catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(5);
    await expect(reconnectOutcome).resolves.toMatchObject({
      code: "attempt-failed",
      attempts: 2,
    });
    expect(attempts).toBe(4);
    await lifecycle.close();
  });

  it("rejects lifecycle settings outside the documented ceilings", () => {
    expect(() =>
      createConnectionLifecycle(async () => createInProcessTransportPair()[0], {
        maxAttempts: 6,
      }),
    ).toThrow(RangeError);
    expect(() =>
      createConnectionLifecycle(async () => createInProcessTransportPair()[0], {
        connectTimeoutMs: 120_001,
      }),
    ).toThrow(RangeError);
  });
});
