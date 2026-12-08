import { describe, expect, it } from "vitest";
import {
  acceptPairingInvitation,
  authenticateInvitationOwner,
  createInProcessTransportPair,
  createPairingInvitation,
  createPeerIdentity,
  PairingError,
  verifyPairingInvitation,
} from "../src/index.js";
import { encodePairingTranscript } from "../src/pairing.js";

describe("browser pairing invitations", () => {
  it("encodes the same authentication transcript canonically", () => {
    const transcript = {
      invitationId: "invite-1",
      protocolVersion: 1 as const,
      guestFingerprint: `spki-sha256:${"A".repeat(64)}`,
      ownerFingerprint: `spki-sha256:${"B".repeat(64)}`,
      guestLocalCertificate: `sha256:${"C".repeat(64)}`,
      guestRemoteCertificate: `sha256:${"D".repeat(64)}`,
      ownerLocalCertificate: `sha256:${"D".repeat(64)}`,
      ownerRemoteCertificate: `sha256:${"C".repeat(64)}`,
      guestNonce: new Uint8Array(32).fill(1),
      ownerNonce: new Uint8Array(32).fill(2),
      capabilities: ["photo.read", "photo.control"],
      issuedAt: 1_800_000_000_000,
      expiresAt: 1_800_000_060_000,
    };
    const reversedKeys = Object.fromEntries(
      Object.entries(transcript).reverse(),
    ) as typeof transcript;

    expect(encodePairingTranscript(transcript)).toEqual(
      encodePairingTranscript(reversedKeys),
    );
    expect(encodePairingTranscript(transcript)).not.toEqual(
      encodePairingTranscript({
        ...transcript,
        guestNonce: new Uint8Array(32).fill(3),
      }),
    );
  });

  it("issues a signed invitation with sorted capabilities and no exported private key", async () => {
    const owner = await createPeerIdentity();
    const invitee = await createPeerIdentity();
    const handle = await createPairingInvitation(owner, {
      expectedPeerFingerprint: invitee.fingerprint,
      capabilities: ["photo.read", "photo.control"],
      expiresAt: Date.now() + 60_000,
    });
    const verified = await verifyPairingInvitation(handle.token);

    expect(verified).toMatchObject({
      id: handle.id,
      issuerFingerprint: owner.fingerprint,
      expectedPeerFingerprint: invitee.fingerprint,
      capabilities: ["photo.control", "photo.read"],
    });
    expect(handle.token).not.toContain(owner.fingerprint);
    expect(owner.privateKey.extractable).toBe(false);
  });

  it("rejects a changed signature payload and expired invitation", async () => {
    const owner = await createPeerIdentity();
    const handle = await createPairingInvitation(owner, {
      capabilities: ["remote.call"],
      expiresAt: Date.now() + 60_000,
    });
    const altered = `${handle.token.slice(0, -1)}${handle.token.endsWith("A") ? "B" : "A"}`;
    await expect(verifyPairingInvitation(altered)).rejects.toBeInstanceOf(
      PairingError,
    );

    const expired = await createPairingInvitation(owner, {
      capabilities: ["remote.call"],
      expiresAt: Date.now() + 1,
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    await expect(verifyPairingInvitation(expired.token)).rejects.toMatchObject({
      code: "expired-invitation",
    });
  });

  it("does not echo a bearer token into pairing errors", async () => {
    const token = "synthetic-secret-invitation-token-7c2e";
    let thrown: unknown;
    try {
      await verifyPairingInvitation(token);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(PairingError);
    expect(thrown).toMatchObject({
      code: "invalid-invitation",
      message: "Peer authentication failed",
    });
    expect(String(thrown)).not.toContain(token);
  });

  it("rejects invalid scope declarations and revoked issuer handles", async () => {
    const owner = await createPeerIdentity();
    await expect(
      createPairingInvitation(owner, {
        capabilities: ["same", "same"],
        expiresAt: Date.now() + 60_000,
      }),
    ).rejects.toThrow("capabilities must be unique");

    const handle = await createPairingInvitation(owner, {
      capabilities: ["remote.call"],
      expiresAt: Date.now() + 60_000,
    });
    const [left] = createInProcessTransportPair();
    handle.revoke();
    await expect(
      authenticateInvitationOwner(left, owner, handle),
    ).rejects.toMatchObject({
      code: "revoked-invitation",
    });
  });

  it("allows only one concurrent owner handshake per invitation", async () => {
    const owner = await createPeerIdentity();
    const handle = await createPairingInvitation(owner, {
      capabilities: ["remote.call"],
      expiresAt: Date.now() + 60_000,
    });
    const [firstOwnerConnection] = createInProcessTransportPair();
    const [secondOwnerConnection] = createInProcessTransportPair();

    const firstAttempt = authenticateInvitationOwner(
      firstOwnerConnection,
      owner,
      handle,
      { timeoutMs: 500 },
    );
    await expect(
      authenticateInvitationOwner(secondOwnerConnection, owner, handle, {
        timeoutMs: 500,
      }),
    ).rejects.toMatchObject({ code: "consumed-invitation" });
    await expect(firstAttempt).rejects.toMatchObject({ code: "timeout" });
  });

  it("does not allow arbitrary transports to claim a WebRTC channel binding", async () => {
    const owner = await createPeerIdentity();
    const guest = await createPeerIdentity();
    const handle = await createPairingInvitation(owner, {
      capabilities: ["remote.call"],
      expiresAt: Date.now() + 60_000,
    });
    const [left, right] = createInProcessTransportPair();
    const rejected = acceptPairingInvitation(left, guest, handle.token, {
      timeoutMs: 500,
    });
    await expect(rejected).rejects.toMatchObject({
      code: "connection-not-owned-by-peer-facade",
      stage: "channel-binding/connection-not-owned-by-peer-facade",
    });
    await expect(rejected).rejects.toBeInstanceOf(PairingError);
    await expect(
      authenticateInvitationOwner(right, owner, handle, { timeoutMs: 500 }),
    ).rejects.toMatchObject({
      code: "disconnected",
    });
  });
});
