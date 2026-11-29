import type { TransportConnection, Unsubscribe } from "./transport.js";

export type ConnectionLifecycleState =
  | "connecting"
  | "connected"
  | "closing"
  | "closed"
  | "failed";

export type ConnectionLifecycleChange =
  | { readonly state: "connecting"; readonly attempt: number }
  | { readonly state: "connected"; readonly connection: TransportConnection }
  | { readonly state: "closing" }
  | { readonly state: "closed" }
  | { readonly state: "failed"; readonly error: ConnectionLifecycleError };

export type ConnectionLifecycleListener = (
  change: ConnectionLifecycleChange,
) => void;

export type ConnectionLifecycleErrorCode =
  | "attempt-timeout"
  | "attempt-failed"
  | "aborted"
  | "closed"
  | "invalid-options";

export class ConnectionLifecycleError extends Error {
  constructor(
    readonly code: ConnectionLifecycleErrorCode,
    message: string,
    readonly attempts: number,
  ) {
    super(message);
    this.name = "ConnectionLifecycleError";
  }
}

export interface ConnectionLifecycleOptions {
  readonly connectTimeoutMs?: number;
  readonly maxAttempts?: number;
  readonly retryDelayMs?: number;
  readonly maxRetryDelayMs?: number;
  readonly signal?: AbortSignal;
}

export interface ConnectionLifecycle {
  readonly state: ConnectionLifecycleState;
  readonly connection: TransportConnection | undefined;
  /** Resolves on the first successful transport/authentication establishment. */
  readonly ready: Promise<TransportConnection>;
  onStateChange(listener: ConnectionLifecycleListener): Unsubscribe;
  /** Starts a new bounded establishment cycle only after a failed cycle. */
  reconnect(options?: {
    readonly signal?: AbortSignal;
  }): Promise<TransportConnection>;
  /** Terminal, idempotent close. In-flight establishment is aborted. */
  close(reason?: string): Promise<void>;
}

interface LifecycleLimits {
  readonly connectTimeoutMs: number;
  readonly maxAttempts: number;
  readonly retryDelayMs: number;
  readonly maxRetryDelayMs: number;
}

const hardMaxConnectTimeoutMs = 120_000;
const hardMaxAttempts = 5;
const hardMaxRetryDelayMs = 10_000;

/**
 * Establish one transport/authentication session with bounded retries.
 * `establish` must only establish and authenticate a connection; it must not
 * replay application operations. Reconnect is explicit and never transparent.
 */
export function createConnectionLifecycle(
  establish: (signal: AbortSignal) => Promise<TransportConnection>,
  options: ConnectionLifecycleOptions = {},
): ConnectionLifecycle {
  if (typeof establish !== "function") {
    throw new TypeError("establish must be a function");
  }
  const limits = readLifecycleLimits(options);
  const listeners = new Set<ConnectionLifecycleListener>();
  let state: ConnectionLifecycleState = "connecting";
  let connection: TransportConnection | undefined;
  let unsubscribeTransport: Unsubscribe | undefined;
  let cycleController: AbortController | undefined;
  let settled = false;
  let initialResolve: (value: TransportConnection) => void = () => {};
  let initialReject: (reason: ConnectionLifecycleError) => void = () => {};
  const ready = new Promise<TransportConnection>((resolve, reject) => {
    initialResolve = resolve;
    initialReject = reject;
  });

  const emit = (change: ConnectionLifecycleChange): void => {
    for (const listener of [...listeners]) listener(change);
  };

  const transition = (change: ConnectionLifecycleChange): void => {
    state = change.state;
    emit(change);
  };

  const failCycle = (error: ConnectionLifecycleError): void => {
    if (state === "closing" || state === "closed") return;
    unsubscribeTransport?.();
    unsubscribeTransport = undefined;
    connection = undefined;
    transition({ state: "failed", error });
    if (!settled) {
      settled = true;
      initialReject(error);
    }
  };

  const connect = async (
    signal: AbortSignal | undefined,
    resolveInitial: boolean,
  ): Promise<TransportConnection> => {
    const controller = new AbortController();
    cycleController = controller;
    let attempts = 0;
    const onAbort = (): void => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    if (signal?.aborted) controller.abort();

    const abortError = (): ConnectionLifecycleError =>
      new ConnectionLifecycleError(
        "aborted",
        "Connection establishment was aborted",
        attempts,
      );

    try {
      for (let attempt = 1; attempt <= limits.maxAttempts; attempt += 1) {
        attempts = attempt;
        if (controller.signal.aborted) throw abortError();
        transition({ state: "connecting", attempt });
        const attemptController = new AbortController();
        const abortAttempt = (): void => attemptController.abort();
        controller.signal.addEventListener("abort", abortAttempt, {
          once: true,
        });
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        const establishment = Promise.resolve().then(() =>
          establish(attemptController.signal),
        );
        // A provider that ignores cancellation can still resolve late. Dispose
        // that connection instead of allowing it to escape the failed attempt.
        void establishment
          .then((lateConnection) => {
            if (attemptController.signal.aborted || controller.signal.aborted) {
              void lateConnection.disconnect(
                "late connection after cancelled attempt",
              );
            }
          })
          .catch(() => {});
        const timeout = new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            attemptController.abort();
            reject(
              new ConnectionLifecycleError(
                "attempt-timeout",
                "Connection attempt timed out",
                attempt,
              ),
            );
          }, limits.connectTimeoutMs);
        });
        let removeCycleAbort = (): void => {};
        const abortedAttempt = new Promise<never>((_, reject) => {
          const onCycleAbort = (): void => reject(abortError());
          if (controller.signal.aborted) {
            onCycleAbort();
          } else {
            controller.signal.addEventListener("abort", onCycleAbort, {
              once: true,
            });
            removeCycleAbort = () =>
              controller.signal.removeEventListener("abort", onCycleAbort);
          }
        });

        try {
          const candidate = await Promise.race([
            establishment,
            timeout,
            abortedAttempt,
          ]);
          if (timeoutId !== undefined) clearTimeout(timeoutId);
          timeoutId = undefined;
          if (controller.signal.aborted) {
            await candidate.disconnect("connection establishment aborted");
            throw abortError();
          }
          if (candidate.state !== "connected") {
            await candidate.disconnect(
              "establish returned a non-connected transport",
            );
            throw new ConnectionLifecycleError(
              "attempt-failed",
              "Establishment did not return a connected transport",
              attempt,
            );
          }
          connection = candidate;
          unsubscribeTransport = candidate.onStateChange((change) => {
            if (state !== "connected") return;
            if (change.state === "disconnected" || change.state === "failed") {
              const error = new ConnectionLifecycleError(
                "attempt-failed",
                "Established transport became unavailable",
                attempts,
              );
              failCycle(error);
            }
          });
          controller.signal.removeEventListener("abort", abortAttempt);
          transition({ state: "connected", connection: candidate });
          if (resolveInitial && !settled) {
            settled = true;
            initialResolve(candidate);
          }
          return candidate;
        } catch (error) {
          attemptController.abort();
          if (timeoutId !== undefined) clearTimeout(timeoutId);
          removeCycleAbort();
          controller.signal.removeEventListener("abort", abortAttempt);
          if (controller.signal.aborted) throw abortError();
          if (attempt === limits.maxAttempts) {
            throw error instanceof ConnectionLifecycleError
              ? error
              : new ConnectionLifecycleError(
                  "attempt-failed",
                  "Connection establishment failed",
                  attempt,
                );
          }
          await waitForRetry(
            retryDelayForAttempt(attempt, limits),
            controller.signal,
          );
        } finally {
          removeCycleAbort();
        }
      }
      throw new ConnectionLifecycleError(
        "attempt-failed",
        "Connection establishment failed",
        attempts,
      );
    } catch (error) {
      const lifecycleError =
        error instanceof ConnectionLifecycleError
          ? error
          : new ConnectionLifecycleError(
              "attempt-failed",
              "Connection establishment failed",
              attempts,
            );
      failCycle(lifecycleError);
      throw lifecycleError;
    } finally {
      signal?.removeEventListener("abort", onAbort);
      if (cycleController === controller) cycleController = undefined;
    }
  };

  const initialCycle = connect(options.signal, true);
  // The ready promise is the public initial result. This catch prevents an
  // unhandled internal cycle rejection when callers only observe `ready`.
  void initialCycle.catch(() => {});

  return {
    get state() {
      return state;
    },
    get connection() {
      return connection;
    },
    ready,
    onStateChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reconnect(reconnectOptions = {}) {
      if (state !== "failed") {
        return Promise.reject(
          new ConnectionLifecycleError(
            "attempt-failed",
            "Reconnect is only available after a failed cycle",
            0,
          ),
        );
      }
      return connect(reconnectOptions.signal, false);
    },
    async close(reason) {
      if (state === "closed" || state === "closing") return;
      cycleController?.abort();
      transition({ state: "closing" });
      const current = connection;
      connection = undefined;
      unsubscribeTransport?.();
      unsubscribeTransport = undefined;
      if (!settled) {
        settled = true;
        initialReject(
          new ConnectionLifecycleError(
            "closed",
            "Connection lifecycle closed before establishment completed",
            0,
          ),
        );
      }
      if (current) await current.disconnect(reason);
      transition({ state: "closed" });
      listeners.clear();
    },
  };
}

function readLifecycleLimits(
  options: ConnectionLifecycleOptions,
): LifecycleLimits {
  const connectTimeoutMs = readInteger(
    options.connectTimeoutMs,
    10_000,
    100,
    hardMaxConnectTimeoutMs,
    "connectTimeoutMs",
  );
  const maxAttempts = readInteger(
    options.maxAttempts,
    3,
    1,
    hardMaxAttempts,
    "maxAttempts",
  );
  const maxRetryDelayMs = readInteger(
    options.maxRetryDelayMs,
    2_000,
    0,
    hardMaxRetryDelayMs,
    "maxRetryDelayMs",
  );
  const retryDelayMs = readInteger(
    options.retryDelayMs,
    250,
    0,
    maxRetryDelayMs,
    "retryDelayMs",
  );
  return { connectTimeoutMs, maxAttempts, retryDelayMs, maxRetryDelayMs };
}

function readInteger(
  value: number | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
  label: string,
): number {
  const result = value ?? fallback;
  if (!Number.isSafeInteger(result) || result < minimum || result > maximum) {
    throw new RangeError(
      `${label} must be an integer between ${minimum} and ${maximum}`,
    );
  }
  return result;
}

function retryDelayForAttempt(
  attempt: number,
  limits: LifecycleLimits,
): number {
  return Math.min(
    limits.retryDelayMs * 2 ** (attempt - 1),
    limits.maxRetryDelayMs,
  );
}

function waitForRetry(delayMs: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(
      new ConnectionLifecycleError(
        "aborted",
        "Connection establishment was aborted",
        0,
      ),
    );
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);
    const onAbort = (): void => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      reject(
        new ConnectionLifecycleError(
          "aborted",
          "Connection establishment was aborted",
          0,
        ),
      );
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
