import {
  acceptPairingInvitation,
  authenticateInvitationOwner,
  createPairingInvitation,
  createPeerEventHub,
  createPeerIdentity,
  createRpcPeer,
  createWebRTCPeer,
  PairingError,
  verifyPairingInvitation,
} from "../../dist/index.js";

const role = new URL(location.href).searchParams.get("role");
const $ = (selector) => document.querySelector(selector);
const status = $("#status");
const roleLabel = $("#role");
const invitationField = $("#invitation");
const localSdp = $("#local-sdp");
const remoteSdp = $("#remote-sdp");
const log = $("#log");
const createInvitationButton = $("#create-invitation");
const joinInvitationButton = $("#join-invitation");
const prepareOfferButton = $("#prepare-offer");
const applyRemoteButton = $("#apply-remote");
const calculator = $("#calculator");
const calculateButton = $("#calculate");
const unauthorizedButton = $("#try-unauthorized");
const malformedButton = $("#send-malformed");
const closeButton = $("#close");

if (role !== "owner" && role !== "guest") {
  status.textContent = "Choose ?role=owner or ?role=guest in the URL";
  createInvitationButton.disabled = true;
  joinInvitationButton.disabled = true;
  throw new Error("URL must select role=owner or role=guest");
}

roleLabel.textContent = `Role: ${role}. Use a second independent browser context with the other role.`;
createInvitationButton.hidden = role !== "owner";
joinInvitationButton.hidden = role !== "guest";
invitationField.readOnly = role === "owner";
prepareOfferButton.hidden = role !== "owner";
applyRemoteButton.hidden = false;
$("#calculate").hidden = role !== "guest";
unauthorizedButton.hidden = role !== "guest";
malformedButton.hidden = role !== "guest";
let identity;
let invitationHandle;
let invitationToken;
let connection;
let session;
let rpc;
let events;
let connectionStartedAt;
let applicationStarted = false;
let pairingStarted = false;
let closed = false;
let addExecutions = 0;
const pc = new RTCPeerConnection({ iceServers: [] });
const webRTCPeer = createWebRTCPeer(pc);

function report(value) {
  log.textContent += `${new Date().toLocaleTimeString()} ${value}\n`;
}

function setStatus(value) {
  status.textContent = value;
}

function updateReadyState() {
  const ready =
    session?.state === "authorized" && connection?.state === "connected";
  calculator.disabled = !ready;
  calculator.hidden = role !== "guest";
  closeButton.disabled = !connection || connection.state === "disconnected";
}

async function initializeApplication(authenticatedSession) {
  if (applicationStarted) return;
  applicationStarted = true;
  session = authenticatedSession;
  rpc = createRpcPeer(connection, session);
  events = createPeerEventHub();
  events.addPeer(connection, session);
  events.onError((error) => report(`Event ${error.code}: ${error.message}`));
  events.subscribe("calculator.result", "calculator.events", (payload) => {
    $("#event-result").textContent =
      `Subscribed result event: ${JSON.stringify(payload)}`;
  });

  if (role === "owner") {
    rpc.registerMethod(
      "calculator.add",
      "calculator.invoke",
      async (payload) => {
        if (
          !payload ||
          typeof payload !== "object" ||
          payload instanceof Uint8Array
        ) {
          throw new TypeError(
            "Expected an object with finite left and right numbers",
          );
        }
        const { left, right } = payload;
        if (
          typeof left !== "number" ||
          !Number.isFinite(left) ||
          typeof right !== "number" ||
          !Number.isFinite(right)
        ) {
          throw new TypeError("Expected finite left and right numbers");
        }
        const result = left + right;
        addExecutions += 1;
        $("#execution-count").value = String(addExecutions);
        $("#rpc-result").textContent =
          `Owner served: ${left} + ${right} = ${result}`;
        await events.broadcast(
          "calculator.result",
          { left, right, result },
          {
            capability: "calculator.events",
          },
        );
        return { left, right, result };
      },
    );
    rpc.registerMethod("calculator.admin", "calculator.admin", () => {
      $("#protected-count").value = String(
        Number($("#protected-count").value) + 1,
      );
      throw new Error("An unauthorized handler must never execute");
    });
    setStatus("paired as owner; waiting for calculator requests");
  } else {
    setStatus("paired as guest; calculator is ready");
  }
  $("#identity").textContent =
    `Local identity: ${identity.fingerprint}\nRemote identity: ${session.remoteIdentityFingerprint}`;
  report(
    `Authenticated ${session.remoteIdentityFingerprint} with capabilities: ${session.capabilities.join(", ")}`,
  );
  updateReadyState();
}

function attachConnection(acceptedConnection) {
  if (connection) {
    void acceptedConnection.disconnect("Only one calculator peer is supported");
    return;
  }
  connection = acceptedConnection;
  connection.onStateChange(({ state: nextState }) => {
    if (nextState === "connected") {
      noteFirstConnection();
      void authenticateConnection();
    }
    if (nextState === "disconnected" || nextState === "failed") {
      calculator.disabled = true;
      setStatus(nextState);
    }
    updateReadyState();
  });
  if (connection.state === "connected") void authenticateConnection();
  setStatus(connection.state);
}

async function authenticateConnection() {
  if (session || pairingStarted || closed) return;
  pairingStarted = true;
  try {
    const authenticated =
      role === "owner"
        ? await authenticateInvitationOwner(
            connection,
            identity,
            invitationHandle,
          )
        : await acceptPairingInvitation(connection, identity, invitationToken);
    await initializeApplication(authenticated);
  } catch (error) {
    pairingStarted = false;
    setStatus("pairing failed");
    const detail =
      error instanceof PairingError
        ? `${role} pairing failed (${error.code}; stage=${error.stage ?? "unknown"})`
        : `${role} pairing failed`;
    report(
      error instanceof PairingError
        ? detail
        : error instanceof Error
          ? `${detail}: ${error.name}`
          : detail,
    );
    updateReadyState();
  }
}

function waitForIceGatheringComplete() {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pc.removeEventListener("icegatheringstatechange", onChange);
      reject(new Error("ICE gathering did not complete within 15 seconds"));
    }, 15_000);
    const onChange = () => {
      if (pc.iceGatheringState !== "complete") return;
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", onChange);
      resolve();
    };
    pc.addEventListener("icegatheringstatechange", onChange);
  });
}

async function setLocalDescription(description) {
  await pc.setLocalDescription(description);
  await waitForIceGatheringComplete();
  localSdp.value = JSON.stringify(pc.localDescription);
}

function parseDescription(value) {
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
      "Description must contain an offer/answer type and SDP string",
    );
  }
  return parsed;
}

createInvitationButton.addEventListener("click", async () => {
  try {
    identity = await createPeerIdentity();
    invitationHandle = await createPairingInvitation(identity, {
      capabilities: ["calculator.events", "calculator.invoke"],
      expiresAt: Date.now() + 5 * 60_000,
    });
    invitationToken = invitationHandle.token;
    invitationField.value = invitationToken;
    $("#identity").textContent = `Owner identity: ${identity.fingerprint}`;
    prepareOfferButton.disabled = false;
    createInvitationButton.disabled = true;
    setStatus("invitation ready; share it with the guest");
    report(
      "Created a five-minute invitation limited to calculator.invoke and calculator.events.",
    );
  } catch (error) {
    setStatus("invitation failed");
    report(error instanceof Error ? error.message : String(error));
  }
});

joinInvitationButton.addEventListener("click", async () => {
  try {
    invitationToken = invitationField.value.trim();
    const verified = await verifyPairingInvitation(invitationToken);
    if (
      !verified.capabilities.includes("calculator.invoke") ||
      !verified.capabilities.includes("calculator.events")
    ) {
      throw new Error(
        "Invitation does not grant the calculator example capabilities",
      );
    }
    identity = await createPeerIdentity();
    joinInvitationButton.disabled = true;
    applyRemoteButton.disabled = false;
    if (connection?.state === "connected") void authenticateConnection();
    $("#identity").textContent =
      `Guest identity: ${identity.fingerprint}\nOwner identity: ${verified.issuerFingerprint}`;
    setStatus("invitation verified; waiting for the owner's offer");
  } catch (error) {
    setStatus("invitation rejected");
    report(error instanceof Error ? error.message : String(error));
  }
});

prepareOfferButton.addEventListener("click", async () => {
  try {
    connectionStartedAt = performance.now();
    attachConnection(
      webRTCPeer.createConnection("infrazero-remote-calculator"),
    );
    await setLocalDescription(await pc.createOffer());
    prepareOfferButton.disabled = true;
    applyRemoteButton.disabled = false;
    setStatus("offer ready; copy it to the guest");
    report("Offer ready. Copy the local description to the guest context.");
  } catch (error) {
    setStatus("offer failed");
    report(error instanceof Error ? error.message : String(error));
  }
});

applyRemoteButton.addEventListener("click", async () => {
  try {
    const description = parseDescription(remoteSdp.value);
    if (role === "guest") {
      if (description.type !== "offer")
        throw new TypeError("Guest needs the owner's offer");
      await pc.setRemoteDescription(description);
      await setLocalDescription(await pc.createAnswer());
      setStatus("answer ready; copy it to the owner");
      report("Answer ready. Copy the local description back to the owner.");
      return;
    }
    if (description.type !== "answer")
      throw new TypeError("Owner needs the guest's answer");
    await pc.setRemoteDescription(description);
    setStatus("connecting");
    report("Answer applied; waiting for the authenticated channel.");
  } catch (error) {
    setStatus("connection setup failed");
    report(error instanceof Error ? error.message : String(error));
  }
});

calculateButton.addEventListener("click", async () => {
  if (!rpc || role !== "guest") return;
  try {
    const result = await rpc.call(
      "calculator.add",
      {
        left: Number($("#left").value),
        right: Number($("#right").value),
      },
      { capability: "calculator.invoke" },
    );
    $("#rpc-result").textContent =
      `RPC response: ${result.left} + ${result.right} = ${result.result}`;
    report(
      `RPC returned ${result.result}; the result event is also subscribed.`,
    );
  } catch (error) {
    report(
      error instanceof Error
        ? `${error.name} (${error.code ?? "error"}): ${error.message}`
        : String(error),
    );
  }
});

unauthorizedButton.addEventListener("click", async () => {
  if (role !== "guest" || !rpc) return;
  try {
    await rpc.call("calculator.admin", null, {
      capability: "calculator.invoke",
    });
    report("Unexpectedly received a result from the protected method.");
  } catch (error) {
    report(
      error instanceof Error
        ? `Unauthorized call rejected: ${error.name} (${error.code ?? "error"}, remote=${error.remoteCode ?? "local"}): ${error.message}`
        : String(error),
    );
  }
});

malformedButton.addEventListener("click", async () => {
  if (connection?.state !== "connected") return;
  await connection.send(new Uint8Array([0xff, 0x00]));
  report(
    "Sent malformed bytes. The RPC/event protocol guards should close the connection without dispatching a method.",
  );
});

closeButton.addEventListener("click", async () => {
  if (closed) return;
  closed = true;
  calculator.disabled = true;
  events?.close();
  rpc?.close();
  await session?.close();
  await webRTCPeer.close();
  pc.close();
  setStatus("closed");
  report("Peer closed.");
});

pc.addEventListener("connectionstatechange", () => {
  if (pc.connectionState === "failed") setStatus("failed");
});

webRTCPeer.onConnection(attachConnection);

function noteFirstConnection() {
  if (
    role !== "owner" ||
    connectionStartedAt === undefined ||
    connection?.state !== "connected"
  )
    return;
  const elapsedMs = Math.round(performance.now() - connectionStartedAt);
  $("#connection-time").textContent =
    `Time to first connection: ${(elapsedMs / 1000).toFixed(2)} seconds ${elapsedMs <= 60_000 ? "(within 60-second target)" : "(over 60-second target)"}`;
  connectionStartedAt = undefined;
}
