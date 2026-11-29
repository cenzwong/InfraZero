import {
  acceptPairingInvitation,
  authenticateInvitationOwner,
  createPairingInvitation,
  createPeerIdentity,
  createRpcPeer,
  createWebRTCPeer,
  verifyPairingInvitation,
} from "../../dist/index.js";
import {
  applyPlaylistDelta,
  applyPlaylistSnapshot,
  createEmptyPlaylist,
} from "./playlist.js";
import {
  createFrameStore,
  createPhotoAssetTransfer,
  validateImageBytes,
} from "./asset-store.js";
import { createFrameRecovery, createFrameSessionGate } from "./recovery.js";

const role = new URL(location.href).searchParams.get("role");
const $ = (selector) => document.querySelector(selector);
const status = $("#status");
const invitationField = $("#invitation");
const assetInvitationField = $("#asset-invitation");
const localSdp = $("#local-sdp");
const remoteSdp = $("#remote-sdp");
const log = $("#log");
const createInvitationButton = $("#create-invitation");
const joinInvitationButton = $("#join-invitation");
const prepareOfferButton = $("#prepare-offer");
const applyRemoteButton = $("#apply-remote");
const previousButton = $("#previous");
const nextButton = $("#next");
const unauthorizedButton = $("#try-admin");
const closeButton = $("#close");
const addUrlButton = $("#add-url");
const fileInput = $("#image-file");
const urlInput = $("#image-url");
const adminPlaylist = $("#admin-playlist");
const playlistElement = $("#playlist");
const playlistStatus = $("#playlist-status");

if (role !== "admin" && role !== "frame") {
  status.textContent = "Choose ?role=admin or ?role=frame in the URL";
  createInvitationButton.disabled = true;
  joinInvitationButton.disabled = true;
  throw new Error("URL must select role=admin or role=frame");
}

$("#role").textContent =
  `Role: ${role}. Use another independent browser context for the other role.`;
createInvitationButton.hidden = role !== "admin";
joinInvitationButton.hidden = role !== "frame";
prepareOfferButton.hidden = role !== "admin";
invitationField.readOnly = role === "admin";
assetInvitationField.readOnly = role === "admin";
previousButton.hidden = role !== "admin";
nextButton.hidden = role !== "admin";
unauthorizedButton.hidden = role !== "admin";
adminPlaylist.hidden = role !== "admin";

const frameStore = role === "frame" ? createFrameStore() : undefined;
const recovery = frameStore ? createFrameRecovery(frameStore) : undefined;
const sessionGate = frameStore ? createFrameSessionGate(frameStore) : undefined;
let frameState = recovery?.getState() ?? createEmptyPlaylist();
if (recovery) frameState = await recovery.load();
let adminState = createEmptyPlaylist();
let index = 0;
let adminMutationQueue = Promise.resolve();
let identity;
let invitation;
let assetInvitation;
let invitationToken;
let assetInvitationToken;
let controlConnection;
let assetConnection;
let controlSession;
let assetSession;
let sessionScope;
let rpc;
let assetTransfer;
let pairingStarted = false;
let initialized = false;
let closed = false;
const incomingAssetWaiters = new Map();
const incomingAssets = new Map();
const incomingAssetCleanup = new Map();
let activeObjectUrl;
let releaseObjectUrl;
let renderGeneration = 0;
let autoAdvanceTimer;
let releaseAutoAdvance;

const pc = new RTCPeerConnection({ iceServers: [] });
const webRTCPeer = createWebRTCPeer(pc);

function report(message) {
  log.textContent += `${new Date().toLocaleTimeString()} ${message}\n`;
}

function setStatus(value) {
  status.textContent = value;
}

function updateControls() {
  const itemCount =
    role === "frame" ? frameState.items.length : adminState.items.length;
  const ready =
    controlSession?.state === "authorized" &&
    assetSession?.state === "authorized" &&
    controlConnection?.state === "connected" &&
    assetConnection?.state === "connected";
  previousButton.disabled = !ready || itemCount === 0;
  nextButton.disabled = !ready || itemCount === 0;
  unauthorizedButton.disabled = !ready;
  addUrlButton.disabled = !ready;
  fileInput.disabled = !ready;
  closeButton.disabled =
    !controlConnection || controlConnection.state === "disconnected";
}

function attachConnection(acceptedConnection) {
  if (!controlConnection) {
    controlConnection = acceptedConnection;
  } else if (!assetConnection) {
    assetConnection = acceptedConnection;
  } else {
    void acceptedConnection.disconnect(
      "Only control and asset channels are supported",
    );
    return;
  }
  acceptedConnection.onStateChange(({ state: nextState }) => {
    if (nextState === "connected") void authenticateConnection();
    if (nextState === "disconnected" || nextState === "failed") {
      setStatus(nextState);
      if (role === "frame") sessionScope?.close();
    }
    updateControls();
  });
  setStatus(acceptedConnection.state);
  if (
    controlConnection?.state === "connected" &&
    assetConnection?.state === "connected"
  ) {
    void authenticateConnection();
  }
}

async function initializeApplication(authenticatedControl, authenticatedAsset) {
  if (initialized || closed) return;
  initialized = true;
  controlSession = authenticatedControl;
  assetSession = authenticatedAsset;
  rpc = createRpcPeer(controlConnection, controlSession);
  assetTransfer = createPhotoAssetTransfer(assetConnection, assetSession);
  if (role === "frame") {
    sessionScope = sessionGate.activate();
    sessionScope.trackPeer(assetTransfer);
    sessionScope.trackPeer(rpc);
    bindIncomingAssets();
    registerFrameMethods();
    frameState = recovery.getState();
    index = Math.min(index, Math.max(0, frameState.items.length - 1));
    await renderFrame();
    observeVisibility();
    setStatus(`paired frame; committed revision ${frameState.revision}`);
  } else {
    registerAdminControls();
    adminState = createEmptyPlaylist();
    renderAdminPlaylist();
    const stored = await rpc.call("frame.committed", null, {
      capability: "frame.control",
    });
    if (stored.revision > adminState.revision) {
      adminState = applyPlaylistSnapshot(adminState, {
        type: "snapshot",
        revision: stored.revision,
        items: stored.items,
      });
      renderAdminPlaylist();
    }
    playlistStatus.textContent = `Paired with frame revision ${stored.revision}.`;
    setStatus("paired admin; playlist and image transfer are ready");
  }
  $("#identity").textContent =
    `Local identity: ${identity.fingerprint}\nRemote identity: ${controlSession.remoteIdentityFingerprint}`;
  report(
    `Authenticated ${controlSession.remoteIdentityFingerprint}; control capabilities: ${controlSession.capabilities.join(", ")}; asset capabilities: ${assetSession.capabilities.join(", ")}`,
  );
  updateControls();
}

function registerFrameMethods() {
  rpc.registerMethod("frame.committed", "frame.control", () => ({
    revision: frameState.revision,
    items: frameState.items,
  }));
  rpc.registerMethod(
    "frame.applySnapshot",
    "frame.control",
    async ({ snapshot }) => {
      sessionScope.assertCurrent();
      const assets = await assetsForItems(snapshot.items);
      const outcome = await recovery.applySnapshot(
        snapshot,
        assets,
        sessionScope,
      );
      frameState = recovery.getState();
      cleanupCommittedAssets(assets);
      index = Math.min(index, Math.max(0, frameState.items.length - 1));
      await renderFrame();
      updateControls();
      return { status: outcome.status, revision: frameState.revision };
    },
  );
  rpc.registerMethod("frame.applyDelta", "frame.control", async ({ delta }) => {
    sessionScope.assertCurrent();
    if (delta.baseRevision > frameState.revision) {
      return { status: "snapshot-required", revision: frameState.revision };
    }
    if (delta.baseRevision < frameState.revision) {
      const replay = await recovery.applyDelta(delta, [], sessionScope);
      if (replay.status === "duplicate") {
        return { status: "duplicate", revision: frameState.revision };
      }
      throw new Error(
        "Playlist delta is stale; send a full snapshot before retrying.",
      );
    }
    const nextItems =
      delta.operation?.kind === "add"
        ? [...frameState.items, delta.operation.item]
        : frameState.items;
    const assets = await assetsForItems(nextItems);
    const outcome = await recovery.applyDelta(delta, assets, sessionScope);
    if (outcome.status === "snapshot-required") return outcome;
    frameState = recovery.getState();
    cleanupCommittedAssets(assets);
    index = Math.min(index, Math.max(0, frameState.items.length - 1));
    await renderFrame();
    updateControls();
    return { status: outcome.status, revision: frameState.revision };
  });
  rpc.registerMethod("frame.next", "frame.control", async () => {
    stepFrame(1);
    return { index, revision: frameState.revision };
  });
  rpc.registerMethod("frame.previous", "frame.control", async () => {
    stepFrame(-1);
    return { index, revision: frameState.revision };
  });
  rpc.registerMethod("frame.clear", "frame.admin", async () => {
    throw new Error("Admin capability is not granted to this invitation");
  });
}

function bindIncomingAssets() {
  assetTransfer.onAsset((asset) => {
    if (!sessionScope?.isCurrent) {
      asset.bytes.fill(0);
      return;
    }
    incomingAssets.set(asset.assetId, asset);
    incomingAssetCleanup.set(
      asset.assetId,
      sessionScope.trackBuffer(asset.bytes),
    );
    const waiters = incomingAssetWaiters.get(asset.assetId) ?? [];
    incomingAssetWaiters.delete(asset.assetId);
    for (const waiter of waiters) {
      clearTimeout(waiter.timer);
      waiter.resolve(asset);
    }
    report(
      `Received image ${asset.assetId} (${asset.size} bytes; ${asset.mediaType}).`,
    );
  });
  assetTransfer.onError((error) =>
    report(`Image transfer rejected (${error.code}): ${error.message}`),
  );
  sessionScope.trackCleanup(() => {
    for (const waiters of incomingAssetWaiters.values()) {
      for (const waiter of waiters) {
        clearTimeout(waiter.timer);
        waiter.reject(
          new Error("Frame session ended before the image arrived."),
        );
      }
    }
    incomingAssetWaiters.clear();
    incomingAssets.clear();
    incomingAssetCleanup.clear();
  });
}

async function assetsForItems(items) {
  if (!frameStore) return [];
  const ids = [
    ...new Set(
      items.filter((item) => item.kind === "asset").map((item) => item.assetId),
    ),
  ];
  const received = [];
  for (const assetId of ids) {
    if (incomingAssets.has(assetId)) {
      received.push(incomingAssets.get(assetId));
      continue;
    }
    const stored = await frameStore.readAsset(assetId);
    if (stored) continue;
    received.push(await waitForAsset(assetId));
  }
  return received;
}

function waitForAsset(assetId) {
  if (incomingAssets.has(assetId))
    return Promise.resolve(incomingAssets.get(assetId));
  return new Promise((resolve, reject) => {
    const waiters = incomingAssetWaiters.get(assetId) ?? [];
    const timer = setTimeout(() => {
      const remaining = (incomingAssetWaiters.get(assetId) ?? []).filter(
        (waiter) => waiter.resolve !== resolve,
      );
      if (remaining.length) incomingAssetWaiters.set(assetId, remaining);
      else incomingAssetWaiters.delete(assetId);
      reject(new Error(`Timed out waiting for image transfer ${assetId}.`));
    }, 30_000);
    waiters.push({ resolve, reject, timer });
    incomingAssetWaiters.set(assetId, waiters);
  });
}

function cleanupCommittedAssets(assets) {
  for (const asset of assets) {
    incomingAssets.delete(asset.assetId);
    incomingAssetCleanup.get(asset.assetId)?.();
    incomingAssetCleanup.delete(asset.assetId);
    asset.bytes.fill(0);
  }
}

async function renderFrame() {
  const generation = ++renderGeneration;
  const display = $("#display");
  releaseDisplayedObjectUrl();
  display.replaceChildren();
  if (!frameState.items.length) {
    const empty = document.createElement("p");
    empty.textContent = "No images in the committed playlist";
    display.append(empty);
    updateAutoAdvance();
    return;
  }
  index =
    ((index % frameState.items.length) + frameState.items.length) %
    frameState.items.length;
  const item = frameState.items[index];
  const image = document.createElement("img");
  image.alt = `Frame item ${index + 1}`;
  image.style.maxWidth = "100%";
  image.style.maxHeight = "55vh";
  const caption = document.createElement("p");
  caption.textContent = `Item ${index + 1} of ${frameState.items.length} · revision ${frameState.revision}`;
  display.append(image, caption);
  if (item.kind === "url") {
    image.src = item.url;
    image.onerror = () => {
      if (generation === renderGeneration)
        caption.textContent = `Unavailable image · ${item.url}`;
    };
  } else {
    const asset =
      incomingAssets.get(item.assetId) ??
      (await frameStore.readAsset(item.assetId));
    if (generation !== renderGeneration) return;
    if (!asset) {
      caption.textContent = "Stored image is unavailable";
      return;
    }
    activeObjectUrl = URL.createObjectURL(
      new Blob([asset.bytes], { type: asset.mediaType }),
    );
    releaseObjectUrl = sessionScope?.trackObjectURL(activeObjectUrl);
    image.src = activeObjectUrl;
  }
  updateAutoAdvance();
}

function releaseDisplayedObjectUrl() {
  if (!activeObjectUrl) return;
  URL.revokeObjectURL(activeObjectUrl);
  releaseObjectUrl?.();
  activeObjectUrl = undefined;
  releaseObjectUrl = undefined;
}

function stepFrame(direction) {
  if (!frameState.items.length) return;
  index =
    (index + direction + frameState.items.length) % frameState.items.length;
  void renderFrame();
}

function updateAutoAdvance() {
  if (autoAdvanceTimer) clearInterval(autoAdvanceTimer);
  releaseAutoAdvance?.();
  autoAdvanceTimer = undefined;
  releaseAutoAdvance = undefined;
  if (
    role !== "frame" ||
    !sessionScope?.isCurrent ||
    document.hidden ||
    frameState.items.length < 2
  )
    return;
  autoAdvanceTimer = setInterval(() => stepFrame(1), 15_000);
  releaseAutoAdvance = sessionScope.trackTimer(autoAdvanceTimer, clearInterval);
}

function observeVisibility() {
  const onVisibility = () => updateAutoAdvance();
  document.addEventListener("visibilitychange", onVisibility);
  sessionScope.trackSubscription(() =>
    document.removeEventListener("visibilitychange", onVisibility),
  );
  const onPageHide = () => {
    releaseDisplayedObjectUrl();
    sessionScope.close();
  };
  window.addEventListener("pagehide", onPageHide, { once: true });
  sessionScope.trackSubscription(() =>
    window.removeEventListener("pagehide", onPageHide),
  );
}

function registerAdminControls() {
  addUrlButton.addEventListener("click", () => void addUrl());
  fileInput.addEventListener("change", () => void addSelectedFile());
}

function renderAdminPlaylist() {
  playlistElement.replaceChildren();
  adminState.items.forEach((item, itemIndex) => {
    const row = document.createElement("li");
    row.textContent = item.kind === "url" ? item.url : `Image ${itemIndex + 1}`;
    const up = document.createElement("button");
    up.type = "button";
    up.textContent = "Move up";
    up.disabled = itemIndex === 0;
    up.addEventListener("click", () => void moveItem(itemIndex, itemIndex - 1));
    const down = document.createElement("button");
    down.type = "button";
    down.textContent = "Move down";
    down.disabled = itemIndex === adminState.items.length - 1;
    down.addEventListener(
      "click",
      () => void moveItem(itemIndex, itemIndex + 1),
    );
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.addEventListener(
      "click",
      () => void sendDelta({ kind: "remove", itemId: item.id }),
    );
    row.append(" ", up, " ", down, " ", remove);
    playlistElement.append(row);
  });
}

async function addUrl() {
  try {
    const url = urlInput.value.trim();
    const item = { id: crypto.randomUUID(), kind: "url", url };
    await sendDelta({ kind: "add", item });
    urlInput.value = "";
  } catch (error) {
    playlistStatus.textContent =
      error instanceof Error ? error.message : String(error);
  }
}

async function addSelectedFile() {
  const file = fileInput.files?.[0];
  if (!file) return;
  let bytes;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
    validateImageBytes(bytes);
    const receipt = await assetTransfer.send(bytes);
    const item = {
      id: crypto.randomUUID(),
      kind: "asset",
      assetId: receipt.transferId,
    };
    await sendDelta({ kind: "add", item });
    playlistStatus.textContent = `Transferred and committed ${file.name} (${receipt.size} bytes).`;
  } catch (error) {
    playlistStatus.textContent =
      error instanceof Error ? error.message : String(error);
  } finally {
    bytes?.fill(0);
    fileInput.value = "";
  }
}

function sendDelta(operation) {
  const pending = adminMutationQueue.then(
    () => commitDelta(operation),
    () => commitDelta(operation),
  );
  adminMutationQueue = pending.catch(() => {});
  return pending;
}

async function commitDelta(operation) {
  if (!rpc || role !== "admin") return;
  const delta = {
    type: "delta",
    operationId: crypto.randomUUID(),
    baseRevision: adminState.revision,
    revision: adminState.revision + 1,
    operation,
  };
  const staged = applyPlaylistDelta(adminState, delta);
  const response = await rpc.call(
    "frame.applyDelta",
    { delta },
    { capability: "frame.control" },
  );
  if (response.status === "snapshot-required") {
    await sendSnapshot(staged);
  } else {
    adminState = staged;
  }
  renderAdminPlaylist();
  playlistStatus.textContent = `Frame confirmed revision ${adminState.revision}.`;
}

async function moveItem(from, to) {
  const ids = adminState.items.map(({ id }) => id);
  const [itemId] = ids.splice(from, 1);
  ids.splice(to, 0, itemId);
  await sendDelta({ kind: "reorder", itemIds: ids });
}

async function sendSnapshot(state = adminState) {
  const snapshot = {
    type: "snapshot",
    revision: state.revision,
    items: state.items,
  };
  const response = await rpc.call(
    "frame.applySnapshot",
    { snapshot },
    { capability: "frame.control" },
  );
  adminState = state;
  renderAdminPlaylist();
  playlistStatus.textContent = `Full snapshot committed at revision ${response.revision}.`;
}

async function authenticateConnection() {
  if (
    pairingStarted ||
    initialized ||
    closed ||
    !identity ||
    controlConnection?.state !== "connected" ||
    assetConnection?.state !== "connected"
  )
    return;
  pairingStarted = true;
  try {
    const authenticate =
      role === "admin" ? authenticateInvitationOwner : acceptPairingInvitation;
    const [authenticatedControl, authenticatedAsset] =
      role === "admin"
        ? await Promise.all([
            authenticate(controlConnection, identity, invitation),
            authenticate(assetConnection, identity, assetInvitation),
          ])
        : await Promise.all([
            authenticate(controlConnection, identity, invitationToken),
            authenticate(assetConnection, identity, assetInvitationToken),
          ]);
    await initializeApplication(authenticatedControl, authenticatedAsset);
  } catch (error) {
    pairingStarted = false;
    setStatus("pairing failed");
    report(
      error instanceof Error
        ? `${error.name}: ${error.message}`
        : String(error),
    );
  }
}

function waitForIceGatheringComplete() {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () =>
        reject(new Error("ICE gathering did not complete within 15 seconds")),
      15_000,
    );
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
      "Description must contain a valid offer/answer type and SDP string",
    );
  }
  return parsed;
}

createInvitationButton.addEventListener("click", async () => {
  try {
    identity = await createPeerIdentity();
    invitation = await createPairingInvitation(identity, {
      capabilities: ["frame.control"],
      expiresAt: Date.now() + 5 * 60_000,
    });
    assetInvitation = await createPairingInvitation(identity, {
      capabilities: ["frame.asset.transfer"],
      expiresAt: Date.now() + 5 * 60_000,
    });
    invitationToken = invitation.token;
    assetInvitationToken = assetInvitation.token;
    invitationField.value = invitationToken;
    assetInvitationField.value = assetInvitationToken;
    $("#identity").textContent = `Admin identity: ${identity.fingerprint}`;
    prepareOfferButton.disabled = false;
    createInvitationButton.disabled = true;
    setStatus(
      "two scoped invitations ready; share both with the frame context",
    );
    report(
      "Created separate five-minute control and image-transfer invitations.",
    );
  } catch (error) {
    setStatus("invitation failed");
    report(error instanceof Error ? error.message : String(error));
  }
});

joinInvitationButton.addEventListener("click", async () => {
  try {
    invitationToken = invitationField.value.trim();
    assetInvitationToken = assetInvitationField.value.trim();
    const [verifiedControl, verifiedAsset] = await Promise.all([
      verifyPairingInvitation(invitationToken),
      verifyPairingInvitation(assetInvitationToken),
    ]);
    if (!verifiedControl.capabilities.includes("frame.control"))
      throw new Error("Control invitation lacks frame.control");
    if (!verifiedAsset.capabilities.includes("frame.asset.transfer"))
      throw new Error("Image invitation lacks frame.asset.transfer");
    identity = await createPeerIdentity();
    joinInvitationButton.disabled = true;
    applyRemoteButton.disabled = false;
    if (
      controlConnection?.state === "connected" &&
      assetConnection?.state === "connected"
    )
      void authenticateConnection();
    $("#identity").textContent =
      `Frame identity: ${identity.fingerprint}\nAdmin identity: ${verifiedControl.issuerFingerprint}`;
    setStatus("both invitations verified; waiting for admin offer");
  } catch (error) {
    setStatus("invitation rejected");
    report(error instanceof Error ? error.message : String(error));
  }
});

prepareOfferButton.addEventListener("click", async () => {
  try {
    controlConnection = webRTCPeer.createConnection("infrazero-frame-control");
    assetConnection = webRTCPeer.createConnection("infrazero-frame-assets");
    attachLocalConnection(controlConnection);
    attachLocalConnection(assetConnection);
    await setLocalDescription(await pc.createOffer());
    prepareOfferButton.disabled = true;
    applyRemoteButton.disabled = false;
    setStatus(
      "offer with control and asset channels ready; copy it to the frame context",
    );
  } catch (error) {
    setStatus("offer failed");
    report(error instanceof Error ? error.message : String(error));
  }
});

function attachLocalConnection(connection) {
  connection.onStateChange(({ state: nextState }) => {
    if (nextState === "connected") void authenticateConnection();
    if (nextState === "disconnected" || nextState === "failed")
      setStatus(nextState);
    updateControls();
  });
  if (connection.state === "connected") void authenticateConnection();
}

applyRemoteButton.addEventListener("click", async () => {
  try {
    const description = parseDescription(remoteSdp.value);
    if (role === "frame") {
      if (description.type !== "offer")
        throw new TypeError("Frame needs admin offer");
      await pc.setRemoteDescription(description);
      await setLocalDescription(await pc.createAnswer());
      setStatus(
        "answer with control and asset channels ready; copy it to admin context",
      );
      return;
    }
    if (description.type !== "answer")
      throw new TypeError("Admin needs frame answer");
    await pc.setRemoteDescription(description);
    setStatus("connecting");
  } catch (error) {
    setStatus("connection setup failed");
    report(error instanceof Error ? error.message : String(error));
  }
});

async function sendCommand(method) {
  if (role !== "admin" || !rpc || adminState.items.length === 0) return;
  try {
    const result = await rpc.call(method, null, {
      capability: "frame.control",
    });
    $("#ack").textContent =
      `Frame selected item ${result.index + 1} of revision ${result.revision}.`;
    report(`Remote command ${method} committed at item ${result.index + 1}.`);
  } catch (error) {
    report(
      error instanceof Error
        ? `${error.name} (${error.code ?? "error"}, remote=${error.remoteCode ?? "local"}): ${error.message}`
        : String(error),
    );
  }
}

nextButton.addEventListener("click", () => void sendCommand("frame.next"));
previousButton.addEventListener(
  "click",
  () => void sendCommand("frame.previous"),
);
unauthorizedButton.addEventListener("click", async () => {
  try {
    await rpc.call("frame.clear", null, { capability: "frame.control" });
    report("Unexpectedly received a result from the admin-only command.");
  } catch (error) {
    report(
      error instanceof Error
        ? `Rejected admin-only command: ${error.name} (${error.code ?? "error"}, remote=${error.remoteCode ?? "local"})`
        : String(error),
    );
  }
});

closeButton.addEventListener("click", async () => {
  if (closed) return;
  closed = true;
  releaseDisplayedObjectUrl();
  sessionScope?.close();
  rpc?.close();
  assetTransfer?.close();
  await controlSession?.close();
  await assetSession?.close();
  await webRTCPeer.close();
  pc.close();
  setStatus("closed; the frame retains its last committed playlist");
});

if (role === "frame") {
  await renderFrame();
  updateControls();
}
webRTCPeer.onConnection(attachConnection);
