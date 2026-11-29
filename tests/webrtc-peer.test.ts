import { describe, expect, it } from "vitest";
import {
  createWebRTCPeer,
  readWebRTCChannelBinding,
} from "../src/webrtc-peer.js";
import { createResourceBudgetContext } from "../src/resource-budget.js";

const fingerprint = async (certificate: ArrayBuffer): Promise<string> =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", certificate))]
    .map((byte) => byte.toString(16).padStart(2, "0").toUpperCase())
    .join(":");

class FakeDataChannel extends EventTarget {
  binaryType: RTCDataChannel["binaryType"] = "blob";
  bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  ordered = true;
  maxRetransmits: number | null = null;
  maxPacketLifeTime: number | null = null;
  readyState: RTCDataChannelState = "connecting";
  send(): void {}
  close(): void {
    this.readyState = "closed";
    this.dispatchEvent(new Event("close"));
  }
}

const makePeerConnection = async (remoteCertificate: ArrayBuffer) => {
  const localFingerprint = `11:22:33:44:${"55:".repeat(27)}66`;
  const remoteFingerprint = await fingerprint(remoteCertificate);
  const channel = new FakeDataChannel();
  const connectionListeners = new Set<EventListenerOrEventListenerObject>();
  const peerConnection = {
    sctp: {
      transport: {
        state: "connected",
        getRemoteCertificates: () => [remoteCertificate],
      },
    },
    localDescription: {
      type: "offer",
      sdp: `v=0\r\na=fingerprint:sha-256 ${localFingerprint}\r\n`,
    },
    remoteDescription: {
      type: "answer",
      sdp: `v=0\r\na=fingerprint:sha-256 ${remoteFingerprint}\r\n`,
    },
    getTransceivers: () => [],
    createDataChannel: () => channel,
    addEventListener: (
      _type: string,
      listener: EventListenerOrEventListenerObject | null,
    ) => {
      if (listener) connectionListeners.add(listener);
    },
    removeEventListener: (
      _type: string,
      listener: EventListenerOrEventListenerObject | null,
    ) => {
      if (listener) connectionListeners.delete(listener);
    },
    getStats: async () => {
      throw new Error("stats must not be required for certificate binding");
    },
  } as unknown as RTCPeerConnection;
  const peer = createWebRTCPeer(peerConnection);
  const connection = peer.createConnection("binding-test");
  return { connection, peerConnection };
};

describe("WebRTC live channel binding", () => {
  it("binds the connected remote certificate to the negotiated SDP fingerprint", async () => {
    const certificate = new Uint8Array([1, 2, 3, 4]).buffer;
    const { connection } = await makePeerConnection(certificate);

    await expect(readWebRTCChannelBinding(connection)).resolves.toEqual({
      localFingerprint:
        "11:22:33:44:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:55:66",
      remoteFingerprint: await fingerprint(certificate),
    });
  });

  it("rejects when the live remote certificate differs from the negotiated fingerprint", async () => {
    const certificate = new Uint8Array([1, 2, 3, 4]).buffer;
    const { connection, peerConnection } =
      await makePeerConnection(certificate);
    Object.defineProperty(peerConnection, "remoteDescription", {
      value: {
        type: "answer",
        sdp: `v=0\r\na=fingerprint:sha-256 ${"AA:".repeat(31)}AA\r\n`,
      },
    });

    await expect(readWebRTCChannelBinding(connection)).rejects.toMatchObject({
      code: "remote-sdp-certificate-mismatch",
    });
  });
});

describe("WebRTC budget lifecycle", () => {
  it("releases a failed connection, closes an over-budget channel and releases on peer close", async () => {
    const budget = createResourceBudgetContext({
      maxActiveConnections: 1,
      maxUnauthenticatedConnections: 1,
    });
    const channels: FakeDataChannel[] = [];
    const pc = {
      getTransceivers: () => [],
      addEventListener: () => {},
      removeEventListener: () => {},
      createDataChannel: () => {
        const channel = new FakeDataChannel();
        channel.readyState = "open";
        channels.push(channel);
        return channel;
      },
    } as unknown as RTCPeerConnection;
    const peer = createWebRTCPeer(pc, { resourceBudget: budget });
    const first = peer.createConnection("first");
    expect(() => peer.createConnection("over-budget")).toThrow();
    expect(channels[1]?.readyState).toBe("closed");
    const firstChannel = channels[0];
    if (!firstChannel) throw new Error("first channel was not created");
    firstChannel.send = () => {
      throw new Error("synthetic send failure");
    };
    await expect(first.send(new Uint8Array([1]))).rejects.toMatchObject({
      code: "transport-failed",
    });
    expect(first.state).toBe("failed");
    expect(channels[0]?.readyState).toBe("closed");
    const second = peer.createConnection("after-failure");
    expect(second.state).toBe("connected");
    await peer.close();
    const replacement = createWebRTCPeer(pc, { resourceBudget: budget });
    expect(replacement.createConnection("after-close").state).toBe("connected");
    await replacement.close();
    budget.close();
  });
});
