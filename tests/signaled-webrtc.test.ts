import { afterEach, describe, expect, it, vi } from "vitest";
import { establishSignaledWebRTC } from "../src/signaled-webrtc.js";
import { createResourceBudgetContext } from "../src/resource-budget.js";
import { createInProcessTransportPair } from "../src/transport.js";
import type { SignalMessage, SignalingChannel } from "../src/connectivity.js";

class FakeChannel extends EventTarget {
  binaryType: RTCDataChannel["binaryType"] = "blob";
  bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  ordered = true;
  maxRetransmits = null;
  maxPacketLifeTime = null;
  readyState: RTCDataChannelState = "connecting";
  send() {}
  close() {
    this.readyState = "closed";
    this.dispatchEvent(new Event("close"));
  }
}

class FakePeer extends EventTarget {
  static instances: FakePeer[] = [];
  closed = false;
  transceivers: unknown[] = [];
  iceGatheringState: RTCIceGatheringState = "new";
  localDescription: RTCSessionDescription | null = null;
  constructor() {
    super();
    FakePeer.instances.push(this);
  }
  getTransceivers() {
    return this.transceivers;
  }
  async setRemoteDescription(description: RTCSessionDescriptionInit) {
    if (description.sdp === "media") this.transceivers.push({});
  }
  createDataChannel() {
    return new FakeChannel();
  }
  createOffer(): Promise<RTCSessionDescriptionInit> {
    return new Promise(() => {});
  }
  close() {
    this.closed = true;
  }
}

function signalFixture() {
  const handlers = new Set<(message: SignalMessage) => void>();
  const signaling: SignalingChannel = {
    async send() {},
    onMessage(handler) {
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
  };
  return {
    signaling,
    handlers,
    emit(message: SignalMessage) {
      for (const handler of handlers) handler(message);
    },
  };
}

const options = {
  peerId: "remote",
  attemptId: "a_valid_attempt_123",
  ice: { iceServers: [] },
  timeoutMs: 100,
} as const;
afterEach(() => {
  vi.unstubAllGlobals();
  FakePeer.instances = [];
});

describe("untrusted signaling establishment", () => {
  it("rejects invalid options before creating a peer connection", async () => {
    vi.stubGlobal("RTCPeerConnection", FakePeer);
    await expect(
      establishSignaledWebRTC({
        ...options,
        attemptId: "short",
        role: "responder",
        signaling: signalFixture().signaling,
      }),
    ).rejects.toThrow(TypeError);
    expect(FakePeer.instances).toHaveLength(0);
  });

  it("rejects malformed and oversized frames and cleans up without echoing input", async () => {
    vi.stubGlobal("RTCPeerConnection", FakePeer);
    for (const data of [
      new TextEncoder().encode("synthetic-secret-invalid-json"),
      new Uint8Array(65537),
    ]) {
      const fixture = signalFixture();
      const pending = establishSignaledWebRTC({
        ...options,
        role: "responder",
        signaling: fixture.signaling,
      });
      fixture.emit({ peerId: "remote", data });
      const error = await pending.catch((value: unknown) => value);
      expect(String(error)).toBe("Error: WebRTC signaling failed");
      expect(String(error)).not.toContain("synthetic-secret");
      expect(fixture.handlers.size).toBe(0);
      expect(FakePeer.instances.at(-1)?.closed).toBe(true);
    }
  });

  it.each([
    { version: 1, attemptId: options.attemptId, type: "answer", sdp: "x" },
    { version: 2, attemptId: options.attemptId, type: "offer", sdp: "x" },
    {
      version: 1,
      attemptId: options.attemptId,
      type: "offer",
      sdp: "x",
      extra: true,
    },
    { version: 1, attemptId: options.attemptId, type: "offer", sdp: "" },
  ])("rejects a matching attempt with invalid fields %#", async (message) => {
    vi.stubGlobal("RTCPeerConnection", FakePeer);
    const fixture = signalFixture();
    const pending = establishSignaledWebRTC({
      ...options,
      role: "responder",
      signaling: fixture.signaling,
    });
    fixture.emit({
      peerId: "remote",
      data: new TextEncoder().encode(JSON.stringify(message)),
    });
    await expect(pending).rejects.toThrow("WebRTC signaling failed");
    expect(fixture.handlers.size).toBe(0);
    expect(FakePeer.instances[0]?.closed).toBe(true);
  });

  it("ignores unrelated routing labels and attempts until the bounded deadline", async () => {
    vi.stubGlobal("RTCPeerConnection", FakePeer);
    const fixture = signalFixture();
    const pending = establishSignaledWebRTC({
      ...options,
      role: "responder",
      signaling: fixture.signaling,
    });
    fixture.emit({ peerId: "other", data: new Uint8Array(65537) });
    fixture.emit({
      peerId: "remote",
      data: new TextEncoder().encode(
        JSON.stringify({
          version: 1,
          attemptId: "another_attempt_123",
          type: "offer",
          sdp: "x",
        }),
      ),
    });
    await expect(pending).rejects.toThrow("WebRTC signaling failed");
    expect(fixture.handlers.size).toBe(0);
    expect(FakePeer.instances[0]?.closed).toBe(true);
  });

  it("rejects an offer that creates media transceivers", async () => {
    vi.stubGlobal("RTCPeerConnection", FakePeer);
    const fixture = signalFixture();
    const pending = establishSignaledWebRTC({
      ...options,
      role: "responder",
      signaling: fixture.signaling,
    });
    fixture.emit({
      peerId: "remote",
      data: new TextEncoder().encode(
        JSON.stringify({
          version: 1,
          attemptId: options.attemptId,
          type: "offer",
          sdp: "media",
        }),
      ),
    });
    await expect(pending).rejects.toThrow("WebRTC signaling failed");
    expect(FakePeer.instances[0]?.closed).toBe(true);
    expect(fixture.handlers.size).toBe(0);
  });

  it("aborts a stalled offer and releases signaling and peer resources", async () => {
    vi.stubGlobal("RTCPeerConnection", FakePeer);
    const fixture = signalFixture();
    const controller = new AbortController();
    const pending = establishSignaledWebRTC({
      ...options,
      role: "initiator",
      signaling: fixture.signaling,
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toThrow("WebRTC signaling failed");
    expect(fixture.handlers.size).toBe(0);
    expect(FakePeer.instances[0]?.closed).toBe(true);
  });

  it("releases the runtime connection budget when negotiation is aborted", async () => {
    vi.stubGlobal("RTCPeerConnection", FakePeer);
    const context = createResourceBudgetContext({
      maxActiveConnections: 1,
      maxUnauthenticatedConnections: 1,
    });
    const controller = new AbortController();
    const pending = establishSignaledWebRTC({
      ...options,
      role: "initiator",
      signaling: signalFixture().signaling,
      resourceBudget: context,
      signal: controller.signal,
    });
    const [probe] = createInProcessTransportPair();
    expect(() => context.reserveConnection(probe)).toThrow();
    controller.abort();
    await expect(pending).rejects.toThrow("WebRTC signaling failed");
    expect(() => context.reserveConnection(probe)).not.toThrow();
    await probe.disconnect();
    context.close();
  });

  it("closes the owned peer even if a signaling unsubscribe callback throws", async () => {
    vi.stubGlobal("RTCPeerConnection", FakePeer);
    const controller = new AbortController();
    const signaling: SignalingChannel = {
      async send() {},
      onMessage: () => () => {
        throw new Error("provider failure");
      },
    };
    const pending = establishSignaledWebRTC({
      ...options,
      role: "initiator",
      signaling,
      signal: controller.signal,
    });
    controller.abort();
    await expect(pending).rejects.toThrow("WebRTC signaling failed");
    expect(FakePeer.instances[0]?.closed).toBe(true);
  });

  it("sanitizes signaling provider failures and closes its peer", async () => {
    class OfferPeer extends FakePeer {
      override iceGatheringState: RTCIceGatheringState = "complete";
      override localDescription = {
        type: "offer",
        sdp: "v=0",
      } as RTCSessionDescription;
      override async createOffer(): Promise<RTCSessionDescriptionInit> {
        return { type: "offer", sdp: "v=0" };
      }
      async setLocalDescription() {}
    }
    vi.stubGlobal("RTCPeerConnection", OfferPeer);
    const fixture = signalFixture();
    const signaling: SignalingChannel = {
      ...fixture.signaling,
      async send() {
        throw new Error("synthetic-secret-provider-data");
      },
    };
    const error = await establishSignaledWebRTC({
      ...options,
      role: "initiator",
      signaling,
    }).catch((value: unknown) => value);
    expect(String(error)).toBe("Error: WebRTC signaling failed");
    expect(String(error)).not.toContain("synthetic-secret");
    expect(fixture.handlers.size).toBe(0);
    expect(FakePeer.instances[0]?.closed).toBe(true);
  });
});
