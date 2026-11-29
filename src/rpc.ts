import {
  decodeEnvelope,
  encodeEnvelope,
  ProtocolCodecError,
  type OperationOutcome,
  type ProtocolEnvelope,
  type ProtocolError,
  type ProtocolValue,
} from "./protocol.js";
import {
  isAuthenticatedPeerSessionForConnection,
  type AuthenticatedPeerSession,
} from "./pairing.js";
import type { TransportConnection, Unsubscribe } from "./transport.js";
import {
  ResourceBudgetError,
  type ResourceBudgetContext,
} from "./resource-budget.js";

export const DEFAULT_RPC_MAX_ACTIVE_REQUESTS = 32;
export const DEFAULT_RPC_MAX_PENDING_CALLS = 32;
export const DEFAULT_RPC_MAX_COMPLETED_IDS = 256;
export const DEFAULT_RPC_MAX_TIMEOUT_MS = 15_000;
export const RPC_HARD_MAX_MESSAGE_BYTES = 64 * 1024;

const hardMaxActiveRequests = 256;
const hardMaxPendingCalls = 256;
const hardMaxCompletedIds = 4096;
const hardMaxTimeoutMs = 120_000;

export interface RpcPeerOptions {
  readonly maxActiveRequests?: number;
  readonly maxPendingCalls?: number;
  readonly maxCompletedIds?: number;
  readonly maxRequestBytes?: number;
  readonly maxResponseBytes?: number;
  readonly defaultTimeoutMs?: number;
  readonly maxTimeoutMs?: number;
  /** Optional caller-shared runtime-local capacity and per-identity rate limits. */
  readonly resourceBudget?: ResourceBudgetContext;
}

export interface RpcCallOptions {
  /** Capability required by the remote method; checked locally before sending. */
  readonly capability: string;
  readonly timeoutMs?: number;
  /** Cancels the local wait and asks the remote handler to stop cooperatively. */
  readonly signal?: AbortSignal;
}

export interface RpcHandlerContext {
  readonly requestId: string;
  readonly peerId: string;
  /** Cooperative cancellation only; abort cannot roll back application side effects. */
  readonly signal: AbortSignal;
}

export type RpcHandler = (
  payload: ProtocolValue,
  context: RpcHandlerContext,
) => ProtocolValue | Promise<ProtocolValue>;

export interface RpcPeer {
  registerMethod(
    name: string,
    requiredCapability: string,
    handler: RpcHandler,
  ): Unsubscribe;
  call(
    method: string,
    payload: ProtocolValue,
    options: RpcCallOptions,
  ): Promise<ProtocolValue>;
  close(): void;
}

export type RpcErrorCode =
  | "not-authorized"
  | "method-not-found"
  | "duplicate-id"
  | "invalid-request"
  | "resource-exhausted"
  | "message-too-large"
  | "timeout"
  | "aborted"
  | "disconnected"
  | "handler-failed"
  | "closed"
  | "remote-error";

export class RpcError extends Error {
  constructor(
    readonly code: RpcErrorCode,
    message: string,
    readonly retryable: boolean,
    readonly outcome: OperationOutcome,
    readonly remoteCode?: string,
  ) {
    super(message);
    this.name = "RpcError";
  }
}

interface RegisteredMethod {
  readonly capability: string;
  readonly handler: RpcHandler;
}

interface PendingCall {
  readonly resolve: (value: ProtocolValue) => void;
  readonly reject: (error: RpcError) => void;
  readonly timer: ReturnType<typeof setTimeout>;
  readonly signal?: AbortSignal;
  readonly abortHandler?: () => void;
  readonly releaseBudget?: () => void;
}

interface ActiveRequest {
  readonly controller: AbortController;
  releaseBudget?: () => void;
}

export interface RpcLimits {
  readonly maxActiveRequests: number;
  readonly maxPendingCalls: number;
  readonly maxCompletedIds: number;
  readonly maxRequestBytes: number;
  readonly maxResponseBytes: number;
  readonly defaultTimeoutMs: number;
  readonly maxTimeoutMs: number;
  readonly maxFrameBytes: number;
}

/** Attach bounded RPC dispatch to one authenticated provider connection. */
export function createRpcPeer(
  connection: TransportConnection,
  session: AuthenticatedPeerSession,
  options: RpcPeerOptions = {},
): RpcPeer {
  if (!isAuthenticatedPeerSessionForConnection(session, connection)) {
    throw new TypeError(
      "RPC requires a browser-pairing session bound to this connection",
    );
  }
  return createRpcPeerCore(connection, session, options);
}

/** Internal RPC engine for deterministic tests; the package facade enforces pairing. */
export function createRpcPeerCore(
  connection: TransportConnection,
  session: AuthenticatedPeerSession,
  options: RpcPeerOptions = {},
): RpcPeer {
  const limits = resolveRpcLimits(options, connection.maxMessageBytes);
  const methods = new Map<string, RegisteredMethod>();
  const pendingCalls = new Map<string, PendingCall>();
  const activeRequests = new Map<string, ActiveRequest>();
  const completedIds = new Map<string, true>();
  let closed = false;
  let nextIdentifier = 0;
  let unsubscribeMessage: Unsubscribe = () => {};
  let unsubscribeState: Unsubscribe = () => {};

  const rejectPending = (error: RpcError): void => {
    for (const [id, pending] of pendingCalls) {
      pendingCalls.delete(id);
      clearTimeout(pending.timer);
      if (pending.signal && pending.abortHandler) {
        pending.signal.removeEventListener("abort", pending.abortHandler);
      }
      pending.releaseBudget?.();
      pending.reject(error);
    }
  };

  const rememberCompleted = (id: string): void => {
    completedIds.set(id, true);
    while (completedIds.size > limits.maxCompletedIds) {
      const oldest = completedIds.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      completedIds.delete(oldest);
    }
  };

  const failConnection = (reason: string): void => {
    if (closed) return;
    closed = true;
    unsubscribeMessage();
    unsubscribeState();
    methods.clear();
    for (const request of activeRequests.values()) request.controller.abort();
    activeRequests.clear();
    rejectPending(
      new RpcError("disconnected", "RPC connection closed", false, "unknown"),
    );
    void connection.disconnect(reason);
  };

  const sendEnvelope = async (
    envelope: ProtocolEnvelope,
    maxBytes: number,
  ): Promise<void> => {
    const bytes = encodeEnvelope(envelope, { maxMessageBytes: maxBytes });
    await connection.send(bytes);
  };

  const sendRemoteError = async (
    id: string,
    code: string,
    message: string,
    retryable: boolean,
    outcome: OperationOutcome,
  ): Promise<void> => {
    const error: ProtocolError = { code, message, retryable, outcome };
    try {
      await sendEnvelope(
        { version: 1, type: "error", id, error },
        limits.maxResponseBytes,
      );
    } catch {
      failConnection("Could not send bounded RPC error");
    }
  };

  const handleRequest = async (
    envelope: Extract<ProtocolEnvelope, { type: "request" }>,
    messageBytes: number,
  ): Promise<void> => {
    if (activeRequests.has(envelope.id)) {
      failConnection("Duplicate RPC request identifier");
      return;
    }
    if (completedIds.has(envelope.id)) {
      await sendRemoteError(
        envelope.id,
        "duplicate-id",
        "Request identifier was already used",
        false,
        "not-started",
      );
      return;
    }
    if (messageBytes > limits.maxRequestBytes) {
      rememberCompleted(envelope.id);
      await sendRemoteError(
        envelope.id,
        "message-too-large",
        "Request exceeds the configured limit",
        false,
        "not-started",
      );
      return;
    }
    const method = methods.get(envelope.method);
    if (!method) {
      rememberCompleted(envelope.id);
      await sendRemoteError(
        envelope.id,
        "method-not-found",
        "Method is not registered",
        false,
        "not-started",
      );
      return;
    }
    if (activeRequests.size >= limits.maxActiveRequests) {
      rememberCompleted(envelope.id);
      await sendRemoteError(
        envelope.id,
        "resource-exhausted",
        "RPC request capacity is full",
        true,
        "not-started",
      );
      return;
    }
    try {
      session.assertAuthorized(method.capability);
    } catch {
      rememberCompleted(envelope.id);
      await sendRemoteError(
        envelope.id,
        "not-authorized",
        "Operation is not authorized",
        false,
        "not-started",
      );
      return;
    }

    const active: ActiveRequest = { controller: new AbortController() };
    activeRequests.set(envelope.id, active);
    try {
      session.assertAuthorized(method.capability);
    } catch {
      activeRequests.delete(envelope.id);
      rememberCompleted(envelope.id);
      await sendRemoteError(
        envelope.id,
        "not-authorized",
        "Operation is not authorized",
        false,
        "not-started",
      );
      return;
    }
    try {
      if (options.resourceBudget) {
        active.releaseBudget = options.resourceBudget.acquireRpc(
          session.remoteIdentityFingerprint,
          "active",
          messageBytes,
        );
        options.resourceBudget.consumeRequest(
          session.remoteIdentityFingerprint,
        );
      }
    } catch (error) {
      active.releaseBudget?.();
      activeRequests.delete(envelope.id);
      rememberCompleted(envelope.id);
      await sendRemoteError(
        envelope.id,
        error instanceof ResourceBudgetError
          ? error.code
          : "resource-exhausted",
        "Runtime resource budget is exhausted",
        true,
        "not-started",
      );
      return;
    }
    try {
      session.assertAuthorized(method.capability);
    } catch {
      active.releaseBudget?.();
      activeRequests.delete(envelope.id);
      rememberCompleted(envelope.id);
      await sendRemoteError(
        envelope.id,
        "not-authorized",
        "Operation is not authorized",
        false,
        "not-started",
      );
      return;
    }
    try {
      // Check immediately before dispatch; session state may change while parsing.
      const result = await method.handler(envelope.payload, {
        requestId: envelope.id,
        peerId: connection.peerId,
        signal: active.controller.signal,
      });
      if (active.controller.signal.aborted) {
        await sendRemoteError(
          envelope.id,
          "aborted",
          "Request was cancelled",
          false,
          "unknown",
        );
        return;
      }
      await sendEnvelope(
        { version: 1, type: "response", id: envelope.id, payload: result },
        limits.maxResponseBytes,
      );
    } catch (error) {
      const aborted = active.controller.signal.aborted;
      const tooLarge =
        error instanceof Error && /message exceeds/i.test(error.message);
      await sendRemoteError(
        envelope.id,
        aborted ? "aborted" : tooLarge ? "message-too-large" : "handler-failed",
        aborted
          ? "Request was cancelled"
          : tooLarge
            ? "Response exceeds the configured limit"
            : "Remote handler failed",
        false,
        aborted ? "unknown" : "completed",
      );
    } finally {
      active.releaseBudget?.();
      activeRequests.delete(envelope.id);
      rememberCompleted(envelope.id);
    }
  };

  const settlePending = (
    id: string,
    settle: (pending: PendingCall) => void,
  ): void => {
    const pending = pendingCalls.get(id);
    if (!pending) return;
    pendingCalls.delete(id);
    clearTimeout(pending.timer);
    if (pending.signal && pending.abortHandler) {
      pending.signal.removeEventListener("abort", pending.abortHandler);
    }
    pending.releaseBudget?.();
    settle(pending);
  };

  const onMessage = (bytes: Uint8Array): void => {
    if (closed) return;
    let envelope: ProtocolEnvelope;
    try {
      envelope = decodeEnvelope(bytes, {
        maxMessageBytes: limits.maxFrameBytes,
      });
    } catch {
      failConnection("Malformed or oversized RPC frame");
      return;
    }
    if (envelope.type === "request") {
      void handleRequest(envelope, bytes.byteLength);
      return;
    }
    if (envelope.type === "cancel") {
      activeRequests.get(envelope.requestId)?.controller.abort();
      return;
    }
    if (envelope.type === "response") {
      if (bytes.byteLength > limits.maxResponseBytes) {
        settlePending(envelope.id, (pending) =>
          pending.reject(
            new RpcError(
              "message-too-large",
              "Response exceeds the configured limit",
              false,
              "unknown",
            ),
          ),
        );
        return;
      }
      settlePending(envelope.id, (pending) =>
        pending.resolve(envelope.payload),
      );
      return;
    }
    if (envelope.type === "error") {
      if (bytes.byteLength > limits.maxResponseBytes) {
        settlePending(envelope.id, (pending) =>
          pending.reject(
            new RpcError(
              "message-too-large",
              "Error response exceeds the configured limit",
              false,
              "unknown",
            ),
          ),
        );
        return;
      }
      settlePending(envelope.id, (pending) =>
        pending.reject(
          new RpcError(
            "remote-error",
            envelope.error.message,
            envelope.error.retryable,
            envelope.error.outcome,
            envelope.error.code,
          ),
        ),
      );
      return;
    }
    // RPC and event facades may share one authenticated transport. Other
    // protocol frames have their own listener and must not break the RPC peer.
    if (envelope.type === "event" || envelope.type === "heartbeat") return;
    failConnection("Unexpected protocol frame on RPC connection");
  };

  const onStateChange = (change: { state: string }): void => {
    if (change.state === "disconnected" || change.state === "failed") {
      failConnection("RPC transport disconnected");
    }
  };

  unsubscribeMessage = connection.onMessage(onMessage);
  unsubscribeState = connection.onStateChange(onStateChange);

  const peer: RpcPeer = {
    registerMethod(name, requiredCapability, handler) {
      if (closed)
        throw new RpcError(
          "closed",
          "RPC peer is closed",
          false,
          "not-started",
        );
      validateName(name, "method name");
      validateCapability(requiredCapability);
      if (typeof handler !== "function")
        throw new TypeError("handler must be a function");
      if (methods.has(name))
        throw new TypeError("method is already registered");
      const method = { capability: requiredCapability, handler };
      methods.set(name, method);
      return () => {
        if (methods.get(name) === method) methods.delete(name);
      };
    },
    call(method, payload, callOptions) {
      if (closed || connection.state !== "connected") {
        return Promise.reject(
          new RpcError(
            "disconnected",
            "RPC connection is not connected",
            false,
            "not-started",
          ),
        );
      }
      validateName(method, "method name");
      validateCapability(callOptions?.capability);
      let timeoutMs: number;
      try {
        timeoutMs = readTimeout(callOptions.timeoutMs, limits);
      } catch {
        return Promise.reject(
          new RpcError(
            "invalid-request",
            "Call timeout is invalid",
            false,
            "not-started",
          ),
        );
      }
      try {
        session.assertAuthorized(callOptions.capability);
      } catch {
        return Promise.reject(
          new RpcError(
            "not-authorized",
            "Operation is not authorized",
            false,
            "not-started",
          ),
        );
      }
      if (callOptions.signal?.aborted) {
        return Promise.reject(
          new RpcError(
            "aborted",
            "Call was aborted before sending",
            false,
            "not-started",
          ),
        );
      }
      if (pendingCalls.size >= limits.maxPendingCalls) {
        return Promise.reject(
          new RpcError(
            "resource-exhausted",
            "Pending RPC capacity is full",
            true,
            "not-started",
          ),
        );
      }
      const id = createRequestId(++nextIdentifier);
      let bytes: Uint8Array;
      try {
        bytes = encodeEnvelope(
          { version: 1, type: "request", id, method, payload },
          { maxMessageBytes: limits.maxRequestBytes },
        );
      } catch (error) {
        return Promise.reject(
          new RpcError(
            error instanceof ProtocolCodecError &&
              error.code === "message-too-large"
              ? "message-too-large"
              : "invalid-request",
            error instanceof ProtocolCodecError &&
              error.code === "message-too-large"
              ? "Request exceeds the configured limit"
              : "Request payload is invalid",
            false,
            "not-started",
          ),
        );
      }
      let releaseBudget: (() => void) | undefined;
      try {
        releaseBudget = options.resourceBudget?.acquireRpc(
          session.remoteIdentityFingerprint,
          "pending",
          bytes.byteLength,
        );
      } catch {
        return Promise.reject(
          new RpcError(
            "resource-exhausted",
            "Runtime resource budget is exhausted",
            true,
            "not-started",
          ),
        );
      }

      return new Promise<ProtocolValue>((resolve, reject) => {
        const timer = setTimeout(() => {
          settlePending(id, (pending) => {
            pending.reject(
              new RpcError("timeout", "RPC call timed out", true, "unknown"),
            );
            sendCancel(id);
          });
        }, timeoutMs);
        const abortHandler = callOptions.signal
          ? () =>
              settlePending(id, (pending) => {
                pending.reject(
                  new RpcError(
                    "aborted",
                    "RPC call was aborted",
                    false,
                    "unknown",
                  ),
                );
                sendCancel(id);
              })
          : undefined;
        const pending: PendingCall = {
          resolve,
          reject,
          timer,
          ...(callOptions.signal ? { signal: callOptions.signal } : {}),
          ...(abortHandler ? { abortHandler } : {}),
          ...(releaseBudget ? { releaseBudget } : {}),
        };
        pendingCalls.set(id, pending);
        if (callOptions.signal && abortHandler)
          callOptions.signal.addEventListener("abort", abortHandler, {
            once: true,
          });
        if (callOptions.signal?.aborted) {
          settlePending(id, (pending) =>
            pending.reject(
              new RpcError(
                "aborted",
                "Call was aborted before sending",
                false,
                "not-started",
              ),
            ),
          );
          return;
        }
        void connection.send(bytes).catch(() => {
          settlePending(id, (current) =>
            current.reject(
              new RpcError("disconnected", "RPC send failed", false, "unknown"),
            ),
          );
        });
      });
    },
    close() {
      if (closed) return;
      closed = true;
      unsubscribeMessage();
      unsubscribeState();
      methods.clear();
      for (const request of activeRequests.values()) request.controller.abort();
      activeRequests.clear();
      rejectPending(
        new RpcError("closed", "RPC peer is closed", false, "unknown"),
      );
    },
  };

  function sendCancel(requestId: string): void {
    const id = createRequestId(++nextIdentifier);
    void sendEnvelope(
      { version: 1, type: "cancel", id, requestId },
      limits.maxFrameBytes,
    ).catch(() => {});
  }

  if (connection.state !== "connected" || session.state !== "authorized") {
    peer.close();
    throw new RpcError(
      "not-authorized",
      "RPC requires an authorized connected session",
      false,
      "not-started",
    );
  }
  return peer;
}

export function resolveRpcLimits(
  options: RpcPeerOptions,
  transportMaximum = RPC_HARD_MAX_MESSAGE_BYTES,
): RpcLimits {
  const maximum = Math.min(
    transportMaximum ?? RPC_HARD_MAX_MESSAGE_BYTES,
    RPC_HARD_MAX_MESSAGE_BYTES,
  );
  const maxRequestBytes = readInteger(
    options.maxRequestBytes,
    maximum,
    1,
    maximum,
    "maxRequestBytes",
  );
  const maxResponseBytes = readInteger(
    options.maxResponseBytes,
    maximum,
    1,
    maximum,
    "maxResponseBytes",
  );
  const maxActiveRequests = readInteger(
    options.maxActiveRequests,
    DEFAULT_RPC_MAX_ACTIVE_REQUESTS,
    1,
    hardMaxActiveRequests,
    "maxActiveRequests",
  );
  const maxPendingCalls = readInteger(
    options.maxPendingCalls,
    DEFAULT_RPC_MAX_PENDING_CALLS,
    1,
    hardMaxPendingCalls,
    "maxPendingCalls",
  );
  const maxCompletedIds = readInteger(
    options.maxCompletedIds,
    DEFAULT_RPC_MAX_COMPLETED_IDS,
    1,
    hardMaxCompletedIds,
    "maxCompletedIds",
  );
  const maxTimeoutMs = readInteger(
    options.maxTimeoutMs,
    hardMaxTimeoutMs,
    100,
    hardMaxTimeoutMs,
    "maxTimeoutMs",
  );
  const defaultTimeoutMs = readInteger(
    options.defaultTimeoutMs,
    DEFAULT_RPC_MAX_TIMEOUT_MS,
    100,
    maxTimeoutMs,
    "defaultTimeoutMs",
  );
  return {
    maxActiveRequests,
    maxPendingCalls,
    maxCompletedIds,
    maxRequestBytes,
    maxResponseBytes,
    defaultTimeoutMs,
    maxTimeoutMs,
    maxFrameBytes: Math.max(maxRequestBytes, maxResponseBytes),
  };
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

function readTimeout(value: number | undefined, limits: RpcLimits): number {
  const timeout = value ?? limits.defaultTimeoutMs;
  if (
    !Number.isSafeInteger(timeout) ||
    timeout < 100 ||
    timeout > limits.maxTimeoutMs
  ) {
    throw new RangeError(
      `timeoutMs must be an integer between 100 and ${limits.maxTimeoutMs}`,
    );
  }
  return timeout;
}

function validateName(value: string, label: string): void {
  const hasControlCharacter =
    typeof value === "string" &&
    Array.from(value).some((character) => {
      const codePoint = character.codePointAt(0) ?? 0;
      return codePoint <= 0x1f || codePoint === 0x7f;
    });
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 128 ||
    hasControlCharacter
  ) {
    throw new TypeError(
      `${label} must be a non-empty printable string of at most 128 characters`,
    );
  }
}

function validateCapability(value: string): void {
  validateName(value, "capability");
}

function createRequestId(sequence: number): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const random = btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return `rpc-${sequence}-${random}`;
}
