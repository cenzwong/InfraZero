import { describe, expect, it } from "vitest";
import type { AuthenticatedPeerSession } from "../src/pairing.js";
import { createRpcPeerCore } from "../src/rpc.js";
import { createInProcessTransportPair } from "../src/transport.js";

function session(fingerprint: string): AuthenticatedPeerSession {
  const capabilities = ["frame.control"];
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

describe("Remote Frame command slice", () => {
  it("moves the selected card and rejects an admin-only mutation", async () => {
    const [frameConnection, adminConnection] = createInProcessTransportPair();
    const frameRpc = createRpcPeerCore(
      frameConnection,
      session("identity:admin"),
    );
    const adminRpc = createRpcPeerCore(
      adminConnection,
      session("identity:frame"),
    );
    const cards = ["Coastal Light", "Garden Geometry", "Evening Window"];
    let index = 0;
    let protectedCalls = 0;
    frameRpc.registerMethod("frame.next", "frame.control", () => {
      index = (index + 1) % cards.length;
      return { index, title: cards[index] ?? "Unavailable" };
    });
    frameRpc.registerMethod("frame.previous", "frame.control", () => {
      index = (index + cards.length - 1) % cards.length;
      return { index, title: cards[index] ?? "Unavailable" };
    });
    frameRpc.registerMethod("frame.clear", "frame.admin", () => {
      protectedCalls += 1;
      return { cleared: true };
    });

    await expect(
      adminRpc.call("frame.next", null, { capability: "frame.control" }),
    ).resolves.toEqual({ index: 1, title: "Garden Geometry" });
    await expect(
      adminRpc.call("frame.previous", null, { capability: "frame.control" }),
    ).resolves.toEqual({ index: 0, title: "Coastal Light" });
    await expect(
      adminRpc.call("frame.clear", null, { capability: "frame.control" }),
    ).rejects.toMatchObject({
      code: "remote-error",
      remoteCode: "not-authorized",
      outcome: "not-started",
    });
    expect(index).toBe(0);
    expect(protectedCalls).toBe(0);

    frameRpc.close();
    adminRpc.close();
    await Promise.all([
      frameConnection.disconnect(),
      adminConnection.disconnect(),
    ]);
  });
});
