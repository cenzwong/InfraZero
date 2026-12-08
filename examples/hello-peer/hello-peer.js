import { createWebRTCTransportConnection } from "../../dist/index.js";

const role = new URL(location.href).searchParams.get("role");
const status = document.querySelector("#status");
const roleLabel = document.querySelector("#role");
const localSdp = document.querySelector("#local-sdp");
const remoteSdp = document.querySelector("#remote-sdp");
const log = document.querySelector("#log");
const prepareOffer = document.querySelector("#prepare-offer");
const applyRemote = document.querySelector("#apply-remote");
const sendText = document.querySelector("#send-text");
const sendBinary = document.querySelector("#send-binary");
const closeButton = document.querySelector("#close");

if (role !== "offerer" && role !== "answerer") {
  status.textContent = "Choose ?role=offerer or ?role=answerer in the URL";
  prepareOffer.disabled = true;
  applyRemote.disabled = true;
  throw new Error("URL must select role=offerer or role=answerer");
}

roleLabel.textContent = `Role: ${role}. Open this page in a second browser context with the other role.`;
prepareOffer.hidden = role !== "offerer";
const peer = new RTCPeerConnection({ iceServers: [] });
let connection;
let dataChannel;
let closed = false;

function setStatus(value) {
  status.textContent = value;
}

function appendLog(value) {
  log.textContent += `${new Date().toLocaleTimeString()} ${value}\n`;
}

function setSendEnabled(enabled) {
  sendText.disabled = !enabled;
  sendBinary.disabled = !enabled;
  closeButton.disabled = !enabled;
}

function attachChannel(channel) {
  if (dataChannel)
    throw new Error("Only one data channel is supported by this sample");
  dataChannel = channel;
  connection = createWebRTCTransportConnection(channel, {
    peerId: role === "offerer" ? "hello-peer-answerer" : "hello-peer-offerer",
  });
  connection.onStateChange(({ state: connectionState }) => {
    setStatus(connectionState);
    setSendEnabled(connectionState === "connected");
  });
  connection.onMessage(receiveFrame);
  setStatus(connection.state);
  setSendEnabled(connection.state === "connected");
}

function receiveFrame(frame) {
  if (frame.byteLength < 1) {
    appendLog("Rejected empty sample frame");
    return;
  }
  const kind = frame[0];
  const payload = frame.subarray(1);
  if (kind === 1) {
    appendLog(`Text: ${new TextDecoder().decode(payload)}`);
  } else if (kind === 2) {
    appendLog(`Binary: [${[...payload].join(", ")}]`);
  } else {
    appendLog(`Unknown sample frame type: ${kind}`);
  }
}

function waitForIceGatheringComplete() {
  if (peer.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      peer.removeEventListener("icegatheringstatechange", onChange);
      reject(new Error("ICE gathering did not complete within 15 seconds"));
    }, 15_000);
    const onChange = () => {
      if (peer.iceGatheringState !== "complete") return;
      clearTimeout(timer);
      peer.removeEventListener("icegatheringstatechange", onChange);
      resolve();
    };
    peer.addEventListener("icegatheringstatechange", onChange);
  });
}

function parseSessionDescription(value) {
  let parsed;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new TypeError("Description must be copied as JSON");
  }
  if (
    !parsed ||
    (parsed.type !== "offer" && parsed.type !== "answer") ||
    typeof parsed.sdp !== "string"
  ) {
    throw new TypeError(
      "Description must contain a valid offer/answer type and SDP string",
    );
  }
  return parsed;
}

async function prepareLocalDescription(description) {
  await peer.setLocalDescription(description);
  await waitForIceGatheringComplete();
  localSdp.value = JSON.stringify(peer.localDescription);
  setStatus(`waiting for ${role === "offerer" ? "answer" : "connection"}`);
}

prepareOffer.addEventListener("click", async () => {
  try {
    const channel = peer.createDataChannel("infrazero-hello-peer", {
      ordered: true,
    });
    attachChannel(channel);
    await prepareLocalDescription(await peer.createOffer());
    appendLog("Offer ready. Copy the local description to the answerer.");
  } catch (error) {
    setStatus("failed");
    appendLog(error instanceof Error ? error.message : String(error));
  }
});

applyRemote.addEventListener("click", async () => {
  try {
    const description = parseSessionDescription(remoteSdp.value);
    if (role === "answerer") {
      if (description.type !== "offer")
        throw new TypeError("Answerer needs an offer");
      await peer.setRemoteDescription(description);
      await prepareLocalDescription(await peer.createAnswer());
      appendLog(
        "Answer ready. Copy the local description back to the offerer.",
      );
      return;
    }
    if (description.type !== "answer")
      throw new TypeError("Offerer needs an answer");
    await peer.setRemoteDescription(description);
    setStatus("connecting");
    appendLog("Answer applied. Waiting for the data channel to open.");
  } catch (error) {
    setStatus("failed");
    appendLog(error instanceof Error ? error.message : String(error));
  }
});

sendText.addEventListener("click", async () => {
  if (connection?.state !== "connected") return;
  const text = new TextEncoder().encode(
    document.querySelector("#text-message").value,
  );
  await connection.send(joinFrame(1, text));
  appendLog(`Sent text (${text.byteLength} bytes)`);
});

sendBinary.addEventListener("click", async () => {
  if (connection?.state !== "connected") return;
  await connection.send(joinFrame(2, new Uint8Array([0, 1, 127, 255])));
  appendLog("Sent binary [0, 1, 127, 255]");
});

closeButton.addEventListener("click", async () => {
  if (closed) return;
  closed = true;
  setSendEnabled(false);
  await connection?.disconnect("Hello Peer sample closed");
  peer.close();
  setStatus("closed");
  appendLog("Peer closed");
});

peer.addEventListener("connectionstatechange", () => {
  if (peer.connectionState === "failed") {
    setStatus("failed");
    setSendEnabled(false);
  }
});

if (role === "answerer") {
  peer.addEventListener(
    "datachannel",
    (event) => attachChannel(event.channel),
    { once: true },
  );
}

function joinFrame(kind, payload) {
  const frame = new Uint8Array(payload.byteLength + 1);
  frame[0] = kind;
  frame.set(payload, 1);
  return frame;
}
