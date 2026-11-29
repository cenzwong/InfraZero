import { describe, expect, it } from "vitest";
import {
  createInProcessTransportPair,
  createRpcPeer,
  isAuthenticatedPeerSession,
  RpcError,
  type AuthenticatedPeerSession,
} from "../src/index.js";
import { resolveRpcLimits } from "../src/rpc.js";

describe("authenticated RPC boundary", () => {
  it("rejects a structurally forged pairing session", () => {
    const [connection] = createInProcessTransportPair();
    const forgedSession: AuthenticatedPeerSession = {
      remoteIdentityFingerprint: `spki-sha256:${"A".repeat(64)}`,
      capabilities: ["photo.read"],
      state: "authorized",
      isAuthorized: () => true,
      assertAuthorized: () => {},
      close: async () => {},
    };

    expect(isAuthenticatedPeerSession(forgedSession)).toBe(false);
    expect(() => createRpcPeer(connection, forgedSession)).toThrow(TypeError);
  });

  it("preserves explicit typed error outcomes", () => {
    const error = new RpcError(
      "timeout",
      "RPC call timed out",
      true,
      "unknown",
      "remote-timeout",
    );

    expect(error).toMatchObject({
      name: "RpcError",
      code: "timeout",
      retryable: true,
      outcome: "unknown",
      remoteCode: "remote-timeout",
    });
  });

  it("resolves finite defaults within the transport and protocol bounds", () => {
    expect(resolveRpcLimits({}, 32 * 1024)).toMatchObject({
      maxActiveRequests: 32,
      maxPendingCalls: 32,
      maxCompletedIds: 256,
      maxRequestBytes: 32 * 1024,
      maxResponseBytes: 32 * 1024,
      defaultTimeoutMs: 15_000,
      maxTimeoutMs: 120_000,
      maxFrameBytes: 32 * 1024,
    });
  });

  it.each([
    [{ maxActiveRequests: 0 }, 64 * 1024],
    [{ maxPendingCalls: 257 }, 64 * 1024],
    [{ maxCompletedIds: 4097 }, 64 * 1024],
    [{ maxRequestBytes: 65 * 1024 }, 64 * 1024],
    [{ maxResponseBytes: 65 * 1024 }, 64 * 1024],
    [{ maxTimeoutMs: 120_001 }, 64 * 1024],
    [{ maxTimeoutMs: 500, defaultTimeoutMs: 501 }, 64 * 1024],
  ])("rejects out-of-range RPC limits %#", (options, transportMaximum) => {
    expect(() => resolveRpcLimits(options, transportMaximum)).toThrow(
      RangeError,
    );
  });
});
