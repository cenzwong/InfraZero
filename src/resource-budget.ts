import type { TransportConnection, Unsubscribe } from "./transport.js";

export interface ResourceBudgetOptions {
  readonly maxActiveConnections?: number;
  readonly maxUnauthenticatedConnections?: number;
  readonly maxConnectionsPerIdentity?: number;
  readonly maxActiveRpcRequests?: number;
  readonly maxActiveRpcRequestsPerIdentity?: number;
  readonly maxPendingRpcCalls?: number;
  readonly maxPendingRpcCallsPerIdentity?: number;
  readonly maxBufferedRpcBytes?: number;
  readonly maxActiveTransfers?: number;
  readonly maxActiveTransfersPerIdentity?: number;
  readonly maxTransferBytes?: number;
  readonly maxBufferedTransferBytes?: number;
  readonly maxRequestsPerMinute?: number;
  readonly requestBurst?: number;
  readonly maxTrackedIdentities?: number;
  readonly identityIdleMs?: number;
}

export type ResourceBudgetErrorCode = "resource-exhausted" | "closed";

export class ResourceBudgetError extends Error {
  constructor(readonly code: ResourceBudgetErrorCode) {
    super(
      code === "resource-exhausted"
        ? "Runtime resource budget is exhausted"
        : "Resource budget context is closed",
    );
    this.name = "ResourceBudgetError";
  }
}

interface IdentityUsage {
  connections: number;
  activeRpc: number;
  pendingRpc: number;
  rpcBytes: number;
  transfers: number;
  sendBytes: number;
  receiveBytes: number;
  tokens: number;
  tokenTime: number;
  lastUsed: number;
}

interface ConnectionLease {
  identity?: string;
  unsubscribe: Unsubscribe;
  release(): void;
}

export interface ResourceBudgetContext {
  /** Reserve one provider connection before authentication; release on terminal state. */
  reserveConnection(connection: TransportConnection): void;
  /** Associate a reserved connection with a verified authenticated identity. */
  bindConnectionIdentity(
    connection: TransportConnection,
    identityFingerprint: string,
  ): void;
  /** Release a connection reservation. Safe to call more than once. */
  releaseConnection(connection: TransportConnection): void;
  /** Consume one authenticated RPC rate token immediately before dispatch. */
  consumeRequest(identityFingerprint: string): void;
  /** Reserve active handler or pending outbound RPC capacity. */
  acquireRpc(
    identityFingerprint: string,
    kind: "active" | "pending",
    byteLength?: number,
  ): () => void;
  /** Reserve aggregate/per-identity transfer count and direction-specific bytes. */
  acquireTransfer(
    identityFingerprint: string,
    byteLength: number,
    direction: "send" | "receive",
  ): () => void;
  /** Permanently close this context and release connection leases. */
  close(): void;
}

const defaults = {
  maxActiveConnections: 32,
  maxUnauthenticatedConnections: 8,
  maxConnectionsPerIdentity: 4,
  maxActiveRpcRequests: 128,
  maxActiveRpcRequestsPerIdentity: 32,
  maxPendingRpcCalls: 128,
  maxPendingRpcCallsPerIdentity: 32,
  maxBufferedRpcBytes: 16 * 1024 * 1024,
  maxActiveTransfers: 16,
  maxActiveTransfersPerIdentity: 4,
  maxTransferBytes: 16 * 1024 * 1024,
  maxBufferedTransferBytes: 64 * 1024 * 1024,
  maxRequestsPerMinute: 120,
  requestBurst: 30,
  maxTrackedIdentities: 256,
  identityIdleMs: 10 * 60 * 1000,
} as const;

const ceilings = {
  maxActiveConnections: 256,
  maxUnauthenticatedConnections: 32,
  maxConnectionsPerIdentity: 32,
  maxActiveRpcRequests: 1024,
  maxActiveRpcRequestsPerIdentity: 256,
  maxPendingRpcCalls: 1024,
  maxPendingRpcCallsPerIdentity: 256,
  maxBufferedRpcBytes: 256 * 1024 * 1024,
  maxActiveTransfers: 256,
  maxActiveTransfersPerIdentity: 32,
  maxTransferBytes: 64 * 1024 * 1024,
  maxBufferedTransferBytes: 256 * 1024 * 1024,
  maxRequestsPerMinute: 600,
  requestBurst: 120,
  maxTrackedIdentities: 1024,
  identityIdleMs: 60 * 60 * 1000,
} as const;

type LimitName = keyof typeof defaults;

/** Create explicit runtime-local budgets; no global state, timer, service or logger is started. */
export function createResourceBudgetContext(
  options: ResourceBudgetOptions = {},
): ResourceBudgetContext {
  const limits = {} as Record<LimitName, number>;
  for (const name of Object.keys(defaults) as LimitName[]) {
    const value = options[name] ?? defaults[name];
    if (!Number.isSafeInteger(value) || value < 1 || value > ceilings[name]) {
      throw new RangeError(
        `${name} must be a safe integer from 1 through ${ceilings[name]}`,
      );
    }
    limits[name] = value;
  }
  if (
    limits.maxUnauthenticatedConnections > limits.maxActiveConnections ||
    limits.requestBurst > limits.maxRequestsPerMinute
  ) {
    throw new RangeError(
      "Per-identity resource budgets exceed aggregate limits",
    );
  }

  const identities = new Map<string, IdentityUsage>();
  const connectionLeases = new Map<TransportConnection, ConnectionLease>();
  let activeConnections = 0;
  let unauthenticatedConnections = 0;
  let activeRpc = 0;
  let pendingRpc = 0;
  let rpcBytes = 0;
  let activeTransfers = 0;
  let sendBytes = 0;
  let receiveBytes = 0;
  let closed = false;

  const assertOpen = (): void => {
    if (closed) throw new ResourceBudgetError("closed");
  };

  const usageFor = (identity: string): IdentityUsage => {
    assertOpen();
    if (typeof identity !== "string" || identity.length === 0) {
      throw new TypeError("identityFingerprint must be a non-empty string");
    }
    const now = Date.now();
    let usage = identities.get(identity);
    if (usage) {
      usage.lastUsed = now;
      return usage;
    }
    for (const [key, value] of identities) {
      if (
        value.connections === 0 &&
        value.activeRpc === 0 &&
        value.pendingRpc === 0 &&
        value.transfers === 0 &&
        now - value.lastUsed >= limits.identityIdleMs
      ) {
        identities.delete(key);
      }
    }
    if (identities.size >= limits.maxTrackedIdentities) {
      throw new ResourceBudgetError("resource-exhausted");
    }
    usage = {
      connections: 0,
      activeRpc: 0,
      pendingRpc: 0,
      rpcBytes: 0,
      transfers: 0,
      sendBytes: 0,
      receiveBytes: 0,
      tokens: limits.requestBurst,
      tokenTime: now,
      lastUsed: now,
    };
    identities.set(identity, usage);
    return usage;
  };

  const releaseConnection = (connection: TransportConnection): void => {
    const lease = connectionLeases.get(connection);
    if (!lease) return;
    connectionLeases.delete(connection);
    lease.unsubscribe();
    activeConnections -= 1;
    if (lease.identity === undefined) {
      unauthenticatedConnections -= 1;
    } else {
      const usage = identities.get(lease.identity);
      if (usage) {
        usage.connections -= 1;
        usage.lastUsed = Date.now();
      }
    }
  };

  return {
    reserveConnection(connection) {
      assertOpen();
      if (connectionLeases.has(connection)) return;
      if (
        activeConnections >= limits.maxActiveConnections ||
        unauthenticatedConnections >= limits.maxUnauthenticatedConnections
      ) {
        throw new ResourceBudgetError("resource-exhausted");
      }
      activeConnections += 1;
      unauthenticatedConnections += 1;
      const lease: ConnectionLease = {
        unsubscribe: () => {},
        release: () => releaseConnection(connection),
      };
      connectionLeases.set(connection, lease);
      try {
        lease.unsubscribe = connection.onStateChange(({ state }) => {
          if (state === "disconnected" || state === "failed") lease.release();
        });
      } catch (error) {
        lease.release();
        throw error;
      }
      if (
        connection.state === "disconnected" ||
        connection.state === "failed"
      ) {
        lease.release();
        throw new ResourceBudgetError("resource-exhausted");
      }
    },
    bindConnectionIdentity(connection, identityFingerprint) {
      assertOpen();
      let lease = connectionLeases.get(connection);
      if (!lease) {
        this.reserveConnection(connection);
        lease = connectionLeases.get(connection);
      }
      if (!lease) throw new ResourceBudgetError("resource-exhausted");
      if (lease.identity === identityFingerprint) return;
      if (lease.identity !== undefined) {
        throw new ResourceBudgetError("resource-exhausted");
      }
      const identity = usageFor(identityFingerprint);
      if (identity.connections >= limits.maxConnectionsPerIdentity) {
        throw new ResourceBudgetError("resource-exhausted");
      }
      unauthenticatedConnections -= 1;
      identity.connections += 1;
      identity.lastUsed = Date.now();
      lease.identity = identityFingerprint;
    },
    releaseConnection,
    consumeRequest(identityFingerprint) {
      const usage = usageFor(identityFingerprint);
      const now = Date.now();
      const refillPerMs = limits.maxRequestsPerMinute / 60_000;
      usage.tokens = Math.min(
        limits.requestBurst,
        usage.tokens + Math.max(0, now - usage.tokenTime) * refillPerMs,
      );
      usage.tokenTime = now;
      if (usage.tokens < 1) throw new ResourceBudgetError("resource-exhausted");
      usage.tokens -= 1;
    },
    acquireRpc(identityFingerprint, kind, byteLength = 0) {
      if (!Number.isSafeInteger(byteLength) || byteLength < 0) {
        throw new RangeError("RPC byteLength must be a non-negative integer");
      }
      if (byteLength > limits.maxBufferedRpcBytes) {
        throw new ResourceBudgetError("resource-exhausted");
      }
      const usage = usageFor(identityFingerprint);
      const aggregate = kind === "active" ? activeRpc : pendingRpc;
      const perIdentity =
        kind === "active" ? usage.activeRpc : usage.pendingRpc;
      const aggregateLimit =
        kind === "active"
          ? limits.maxActiveRpcRequests
          : limits.maxPendingRpcCalls;
      const identityLimit =
        kind === "active"
          ? limits.maxActiveRpcRequestsPerIdentity
          : limits.maxPendingRpcCallsPerIdentity;
      if (aggregate >= aggregateLimit || perIdentity >= identityLimit) {
        throw new ResourceBudgetError("resource-exhausted");
      }
      if (rpcBytes + byteLength > limits.maxBufferedRpcBytes) {
        throw new ResourceBudgetError("resource-exhausted");
      }
      rpcBytes += byteLength;
      usage.rpcBytes += byteLength;
      if (kind === "active") {
        activeRpc += 1;
        usage.activeRpc += 1;
      } else {
        pendingRpc += 1;
        usage.pendingRpc += 1;
      }
      let released = false;
      return () => {
        if (released) return;
        released = true;
        if (kind === "active") {
          activeRpc -= 1;
          usage.activeRpc -= 1;
        } else {
          pendingRpc -= 1;
          usage.pendingRpc -= 1;
        }
        rpcBytes -= byteLength;
        usage.rpcBytes -= byteLength;
        usage.lastUsed = Date.now();
      };
    },
    acquireTransfer(identityFingerprint, byteLength, direction) {
      if (!Number.isSafeInteger(byteLength) || byteLength < 0) {
        throw new RangeError(
          "transfer byteLength must be a non-negative integer",
        );
      }
      if (byteLength > limits.maxTransferBytes) {
        throw new ResourceBudgetError("resource-exhausted");
      }
      const usage = usageFor(identityFingerprint);
      const usedBytes = direction === "send" ? sendBytes : receiveBytes;
      const identityBytes =
        direction === "send" ? usage.sendBytes : usage.receiveBytes;
      if (
        activeTransfers >= limits.maxActiveTransfers ||
        usage.transfers >= limits.maxActiveTransfersPerIdentity ||
        usedBytes + byteLength > limits.maxBufferedTransferBytes ||
        identityBytes + byteLength > limits.maxBufferedTransferBytes
      ) {
        throw new ResourceBudgetError("resource-exhausted");
      }
      activeTransfers += 1;
      usage.transfers += 1;
      if (direction === "send") {
        sendBytes += byteLength;
        usage.sendBytes += byteLength;
      } else {
        receiveBytes += byteLength;
        usage.receiveBytes += byteLength;
      }
      let released = false;
      return () => {
        if (released) return;
        released = true;
        activeTransfers -= 1;
        usage.transfers -= 1;
        if (direction === "send") {
          sendBytes -= byteLength;
          usage.sendBytes -= byteLength;
        } else {
          receiveBytes -= byteLength;
          usage.receiveBytes -= byteLength;
        }
        usage.lastUsed = Date.now();
      };
    },
    close() {
      if (closed) return;
      closed = true;
      for (const lease of [...connectionLeases.values()]) lease.release();
      identities.clear();
    },
  };
}
