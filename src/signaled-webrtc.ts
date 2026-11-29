import type { IcePolicy, SignalingChannel } from "./connectivity.js";
import type { ResourceBudgetContext } from "./resource-budget.js";
import { createWebRTCPeer, type BoundWebRTCConnection } from "./webrtc-peer.js";

const MAX_SIGNAL_BYTES = 64 * 1024;
const MAX_TIMEOUT_MS = 120_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

/** Application-supplied labels are routing metadata and never authenticate peers. */
export interface SignaledWebRTCOptions {
  readonly signaling: SignalingChannel;
  readonly peerId: string;
  /** Both endpoints must agree on a unique routing identifier for this attempt. */
  readonly attemptId: string;
  readonly role: "initiator" | "responder";
  readonly ice: IcePolicy;
  /** Optional per-connection transport frame limit. */
  readonly maxMessageBytes?: number;
  /** Optional caller-shared runtime-local connection budget. */
  readonly resourceBudget?: ResourceBudgetContext;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

export interface SignaledWebRTCConnection {
  /** Unauthenticated transport; use browser pairing before privileged work. */
  readonly connection: BoundWebRTCConnection;
  /** Close the owned connection and peer connection. The signaling channel stays caller-owned. */
  close(): Promise<void>;
}

/**
 * Negotiate a separate owned WebRTC connection over an untrusted signaling
 * channel. Install the responder before starting the initiator. This function
 * does not authenticate the peer or retry application operations.
 */
export async function establishSignaledWebRTC(
  options: SignaledWebRTCOptions,
): Promise<SignaledWebRTCConnection> {
  if (
    typeof options.peerId !== "string" ||
    !options.peerId ||
    options.peerId.length > 256
  )
    throw new TypeError("Invalid signaling peer ID");
  if (
    typeof options.attemptId !== "string" ||
    !/^[A-Za-z0-9_-]{16,128}$/.test(options.attemptId)
  )
    throw new TypeError("Invalid signaling attempt ID");
  if (options.role !== "initiator" && options.role !== "responder")
    throw new TypeError("Invalid signaling role");
  const timeoutMs = options.timeoutMs ?? 30_000;
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 100 ||
    timeoutMs > MAX_TIMEOUT_MS
  )
    throw new RangeError("Invalid signaling timeout");
  if (
    options.maxMessageBytes !== undefined &&
    (!Number.isSafeInteger(options.maxMessageBytes) ||
      options.maxMessageBytes < 1)
  )
    throw new RangeError("Invalid transport frame limit");
  if (options.signal?.aborted) throw new Error("Signaling aborted");

  const pc = new RTCPeerConnection({
    iceServers: [...options.ice.iceServers],
    ...(options.ice.iceTransportPolicy === undefined
      ? {}
      : { iceTransportPolicy: options.ice.iceTransportPolicy }),
  });
  const facade = createWebRTCPeer(pc, {
    ...(options.maxMessageBytes === undefined
      ? {}
      : { maxMessageBytes: options.maxMessageBytes }),
    ...(options.resourceBudget === undefined
      ? {}
      : { resourceBudget: options.resourceBudget }),
  });
  let owned: BoundWebRTCConnection | undefined;
  let closed = false;
  let unsubscribeSignal = () => {};
  let unsubscribeConnection = () => {};
  const controller = new AbortController();
  const abort = () => controller.abort();
  options.signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, timeoutMs);
  const close = async () => {
    if (closed) return;
    closed = true;
    controller.abort();
    try {
      unsubscribeSignal();
    } catch {
      // A caller-owned signaling provider must not prevent owned cleanup.
    }
    unsubscribeConnection();
    try {
      await facade.close();
    } finally {
      pc.close();
    }
  };
  const check = () => {
    if (controller.signal.aborted)
      throw new Error("Signaling aborted or timed out");
  };
  const wait = <T>(promise: Promise<T>): Promise<T> =>
    new Promise((resolve, reject) => {
      const onAbort = () => {
        cleanup();
        reject(new Error("Signaling aborted or timed out"));
      };
      const cleanup = () =>
        controller.signal.removeEventListener("abort", onAbort);
      if (controller.signal.aborted) return onAbort();
      controller.signal.addEventListener("abort", onAbort, { once: true });
      promise.then(
        (value) => {
          cleanup();
          resolve(value);
        },
        (error) => {
          cleanup();
          reject(error);
        },
      );
    });
  try {
    const incoming = new Promise<BoundWebRTCConnection>((resolve) => {
      if (options.role === "responder") {
        let delivered = false;
        facade.onConnection((connection) => {
          if (delivered) {
            void connection.disconnect("Unexpected additional channel");
            return;
          }
          delivered = true;
          resolve(connection);
        });
      } else {
        facade.onConnection((connection) => {
          void connection.disconnect("Unexpected incoming channel");
        });
      }
    });
    const description = new Promise<RTCSessionDescriptionInit>(
      (resolve, reject) => {
        let received = false;
        unsubscribeSignal = options.signaling.onMessage((message) => {
          if (received || message.peerId !== options.peerId) return;
          try {
            if (
              !(message.data instanceof Uint8Array) ||
              message.data.byteLength > MAX_SIGNAL_BYTES
            )
              throw new Error("Invalid signaling message");
            const value: unknown = JSON.parse(decoder.decode(message.data));
            if (
              typeof value !== "object" ||
              value === null ||
              Array.isArray(value)
            )
              throw new Error("Invalid signaling message");
            const record = value as Record<string, unknown>;
            if (record.attemptId !== options.attemptId) return;
            const expected = options.role === "initiator" ? "answer" : "offer";
            if (
              Object.keys(record).sort().join(",") !==
                "attemptId,sdp,type,version" ||
              record.version !== 1 ||
              record.type !== expected ||
              typeof record.sdp !== "string" ||
              !record.sdp
            )
              throw new Error("Invalid signaling message");
            received = true;
            resolve({ type: expected, sdp: record.sdp });
          } catch {
            received = true;
            reject(new Error("Invalid signaling message"));
          }
        });
      },
    );
    // An answer may arrive while offer transmission is still settling.
    void description.catch(() => {});
    const sendLocal = async () => {
      check();
      if (pc.iceGatheringState !== "complete")
        await wait(
          new Promise<void>((resolve) => {
            const onChange = () => {
              if (pc.iceGatheringState === "complete") {
                pc.removeEventListener("icegatheringstatechange", onChange);
                resolve();
              }
            };
            pc.addEventListener("icegatheringstatechange", onChange);
            controller.signal.addEventListener(
              "abort",
              () => pc.removeEventListener("icegatheringstatechange", onChange),
              { once: true },
            );
            onChange();
          }),
        );
      check();
      const local = pc.localDescription;
      if (!local?.sdp || (local.type !== "offer" && local.type !== "answer"))
        throw new Error("Invalid local description");
      const bytes = encoder.encode(
        JSON.stringify({
          version: 1,
          attemptId: options.attemptId,
          type: local.type,
          sdp: local.sdp,
        }),
      );
      if (bytes.byteLength > MAX_SIGNAL_BYTES)
        throw new Error("Signaling message too large");
      await wait(
        options.signaling.send(
          { peerId: options.peerId, data: bytes },
          controller.signal,
        ),
      );
    };
    if (options.role === "initiator") {
      owned = facade.createConnection("infrazero");
      await wait(pc.setLocalDescription(await wait(pc.createOffer())));
      await sendLocal();
      await wait(pc.setRemoteDescription(await wait(description)));
      if (pc.getTransceivers().length !== 0)
        throw new Error("Media is not supported");
    } else {
      await wait(pc.setRemoteDescription(await wait(description)));
      if (pc.getTransceivers().length !== 0)
        throw new Error("Media is not supported");
      await wait(pc.setLocalDescription(await wait(pc.createAnswer())));
      await sendLocal();
      owned = await wait(incoming);
    }
    const connection = owned;
    if (!connection) throw new Error("No data channel");
    if (connection.state !== "connected")
      await wait(
        new Promise<void>((resolve, reject) => {
          const off = connection.onStateChange((change) => {
            if (change.state === "connected") {
              off();
              resolve();
            } else if (
              change.state === "failed" ||
              change.state === "disconnected"
            ) {
              off();
              reject(new Error("Connection failed"));
            }
          });
          controller.signal.addEventListener("abort", off, { once: true });
          if (connection.state === "connected") {
            off();
            resolve();
          } else if (
            connection.state === "failed" ||
            connection.state === "disconnected"
          ) {
            off();
            reject(new Error("Connection failed"));
          }
        }),
      );
    check();
    unsubscribeSignal();
    unsubscribeSignal = () => {};
    unsubscribeConnection = connection.onStateChange((change) => {
      if (change.state === "failed" || change.state === "disconnected")
        void close();
    });
    if (connection.state !== "connected") throw new Error("Connection failed");
    return { connection, close };
  } catch {
    try {
      await close();
    } catch {
      // The peer connection is closed in close() even if a facade fails.
    }
    throw new Error("WebRTC signaling failed");
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}
