import {
  decodeEnvelope,
  encodeEnvelope,
  type ProtocolEnvelope,
  type ProtocolValue,
} from "./protocol.js";
import {
  domainSeparatedBytes,
  importPeerPublicIdentity,
  signPeerIdentity,
  verifyPeerIdentitySignature,
  type PeerIdentity,
  type PeerPublicIdentity,
} from "./identity.js";
import type { TransportConnection, Unsubscribe } from "./transport.js";
import type { ResourceBudgetContext } from "./resource-budget.js";
import {
  readWebRTCChannelBinding,
  WebRTCChannelBindingError,
} from "./webrtc-peer.js";

const invitationPurpose = "invitation.v1";
const maxCapabilities = 32;
const invitationRecords = new WeakMap<
  PairingInvitationHandle,
  InvitationRecord
>();
const authenticatedSessions = new WeakSet<object>();
const authenticatedSessionConnections = new WeakMap<
  object,
  TransportConnection
>();

export interface PairingInvitationOptions {
  readonly capabilities: readonly string[];
  readonly expiresAt: number;
  readonly expectedPeerFingerprint?: string;
}

export interface PairingInvitationHandle {
  /** Secret bearer token. Keep it out of static assets, URLs, logs and telemetry. */
  readonly token: string;
  readonly id: string;
  revoke(): void;
}

export interface VerifiedPairingInvitation {
  readonly id: string;
  readonly issuerFingerprint: string;
  readonly expectedPeerFingerprint?: string;
  readonly capabilities: readonly string[];
  readonly issuedAt: number;
  readonly expiresAt: number;
}

export interface PairingOptions {
  readonly timeoutMs?: number;
  readonly crypto?: Crypto;
  /** Pass the same context used by the WebRTC provider to bind connection accounting to verified identity. */
  readonly resourceBudget?: ResourceBudgetContext;
}

export interface AuthenticatedPeerSession {
  readonly remoteIdentityFingerprint: string;
  readonly capabilities: readonly string[];
  readonly state: "authorized" | "expired" | "revoked" | "disconnected";
  isAuthorized(capability: string): boolean;
  assertAuthorized(capability: string): void;
  close(): Promise<void>;
}

/** Check that a session was issued by the mutual pairing implementation. */
export function isAuthenticatedPeerSession(
  value: unknown,
): value is AuthenticatedPeerSession {
  return (
    typeof value === "object" &&
    value !== null &&
    authenticatedSessions.has(value)
  );
}

/** Internal guard: an authenticated session is usable only with its paired transport. */
export function isAuthenticatedPeerSessionForConnection(
  value: unknown,
  connection: TransportConnection,
): value is AuthenticatedPeerSession {
  return (
    isAuthenticatedPeerSession(value) &&
    authenticatedSessionConnections.get(value) === connection
  );
}

interface InvitationClaims {
  readonly invitationId: string;
  readonly issuerFingerprint: string;
  readonly issuerPublicKey: Uint8Array;
  readonly expectedPeerFingerprint?: string;
  readonly capabilities: readonly string[];
  readonly issuedAt: number;
  readonly expiresAt: number;
  readonly secret: Uint8Array;
}

interface ParsedInvitation {
  readonly claims: InvitationClaims;
  readonly signature: Uint8Array;
  readonly token: string;
  readonly issuer: PeerPublicIdentity;
}

interface InvitationRecord {
  readonly token: string;
  readonly expiresAt: number;
  readonly capabilities: ReadonlySet<string>;
  readonly activeConnections: Set<TransportConnection>;
  readonly pendingConnections: Set<TransportConnection>;
  revoked: boolean;
  consumed: boolean;
}

interface Transcript {
  readonly invitationId: string;
  readonly protocolVersion: 1;
  readonly guestFingerprint: string;
  readonly ownerFingerprint: string;
  readonly guestLocalCertificate: string;
  readonly guestRemoteCertificate: string;
  readonly ownerLocalCertificate: string;
  readonly ownerRemoteCertificate: string;
  readonly guestNonce: Uint8Array;
  readonly ownerNonce: Uint8Array;
  readonly capabilities: readonly string[];
  readonly issuedAt: number;
  readonly expiresAt: number;
}

/** Issue a signed, single-use browser invitation with an in-memory revocation handle. */
export async function createPairingInvitation(
  owner: PeerIdentity,
  options: PairingInvitationOptions,
  cryptoProvider: Crypto = globalThis.crypto,
): Promise<PairingInvitationHandle> {
  const now = Date.now();
  validateCapabilities(options.capabilities);
  if (!Number.isSafeInteger(options.expiresAt) || options.expiresAt <= now) {
    throw new RangeError(
      "expiresAt must be a future Unix timestamp in milliseconds",
    );
  }
  if (
    options.expectedPeerFingerprint !== undefined &&
    !isIdentityFingerprint(options.expectedPeerFingerprint)
  ) {
    throw new TypeError("expectedPeerFingerprint is malformed");
  }

  const secret = randomBytes(32, cryptoProvider);
  const claims: InvitationClaims = {
    invitationId: toBase64Url(randomBytes(16, cryptoProvider)),
    issuerFingerprint: owner.fingerprint,
    issuerPublicKey: owner.publicKeySpki,
    ...(options.expectedPeerFingerprint === undefined
      ? {}
      : { expectedPeerFingerprint: options.expectedPeerFingerprint }),
    capabilities: [...options.capabilities].sort(),
    issuedAt: now,
    expiresAt: options.expiresAt,
    secret,
  };
  const signedBytes = invitationClaimsBytes(claims);
  const signature = await signPeerIdentity(
    owner,
    invitationPurpose,
    signedBytes,
    cryptoProvider,
  );
  const token = encodeInvitationToken(claims, signature);
  const record: InvitationRecord = {
    token,
    expiresAt: claims.expiresAt,
    capabilities: new Set(claims.capabilities),
    activeConnections: new Set(),
    pendingConnections: new Set(),
    revoked: false,
    consumed: false,
  };
  const handle: PairingInvitationHandle = Object.freeze({
    token,
    id: claims.invitationId,
    revoke() {
      if (record.revoked) return;
      record.revoked = true;
      for (const connection of [
        ...record.pendingConnections,
        ...record.activeConnections,
      ]) {
        void connection.disconnect("Pairing invitation revoked");
      }
      record.pendingConnections.clear();
      record.activeConnections.clear();
    },
  });
  invitationRecords.set(handle, record);
  return handle;
}

/** Verify an invitation token without exposing its bearer secret. */
export async function verifyPairingInvitation(
  token: string,
  cryptoProvider: Crypto = globalThis.crypto,
): Promise<VerifiedPairingInvitation> {
  const { claims } = await parseInvitation(token, cryptoProvider);
  return {
    id: claims.invitationId,
    issuerFingerprint: claims.issuerFingerprint,
    ...(claims.expectedPeerFingerprint === undefined
      ? {}
      : { expectedPeerFingerprint: claims.expectedPeerFingerprint }),
    capabilities: [...claims.capabilities],
    issuedAt: claims.issuedAt,
    expiresAt: claims.expiresAt,
  };
}

/** Run the invitation owner side of the mutual browser pairing exchange. */
export async function authenticateInvitationOwner(
  connection: TransportConnection,
  owner: PeerIdentity,
  invitation: PairingInvitationHandle,
  options: PairingOptions = {},
): Promise<AuthenticatedPeerSession> {
  const cryptoProvider = options.crypto ?? globalThis.crypto;
  const timeoutMs = readTimeout(options.timeoutMs);
  let stage = "validate-invitation";
  const record = invitationRecords.get(invitation);
  if (!record || record.token !== invitation.token)
    throw pairingError("invalid-invitation");
  try {
    assertInvitationActive(record);
    if (record.pendingConnections.size > 0) {
      throw pairingError("consumed-invitation");
    }
    record.pendingConnections.add(connection);
    stage = "receive-guest-hello";
    const hello = await readAuthMessage(connection, timeoutMs);
    if (hello.phase !== "challenge") throw pairingError("invalid-handshake");
    const helloPayload = objectPayload(hello.payload);
    assertExactKeys(helloPayload, [
      "kind",
      "invitation",
      "guestFingerprint",
      "guestPublicKey",
      "guestNonce",
      "guestLocalCertificate",
      "guestRemoteCertificate",
    ]);
    if (
      helloPayload.kind !== "guest-hello" ||
      helloPayload.invitation !== invitation.token
    ) {
      throw pairingError("invalid-handshake");
    }
    stage = "verify-invitation";
    const parsed = await parseInvitation(invitation.token, cryptoProvider);
    assertInvitationActive(record);
    if (
      parsed.claims.invitationId !== invitation.id ||
      parsed.claims.issuerFingerprint !== owner.fingerprint
    ) {
      throw pairingError("invalid-invitation");
    }
    const guestNonce = byteField(helloPayload.guestNonce, 32);
    stage = "validate-guest-identity";
    const guest = await importPeerPublicIdentity(
      byteField(helloPayload.guestPublicKey, 512),
      cryptoProvider,
    );
    if (guest.fingerprint !== helloPayload.guestFingerprint)
      throw pairingError("invalid-proof");
    if (
      parsed.claims.expectedPeerFingerprint &&
      parsed.claims.expectedPeerFingerprint !== guest.fingerprint
    ) {
      throw pairingError("wrong-peer");
    }

    stage = "channel-binding";
    const ownerBinding = await readWebRTCChannelBinding(connection);
    verifyReciprocalBinding(
      ownerBinding,
      stringField(helloPayload.guestLocalCertificate),
      stringField(helloPayload.guestRemoteCertificate),
    );
    const ownerNonce = randomBytes(32, cryptoProvider);
    const transcript: Transcript = {
      invitationId: parsed.claims.invitationId,
      protocolVersion: 1,
      guestFingerprint: guest.fingerprint,
      ownerFingerprint: owner.fingerprint,
      guestLocalCertificate: stringField(helloPayload.guestLocalCertificate),
      guestRemoteCertificate: stringField(helloPayload.guestRemoteCertificate),
      ownerLocalCertificate: ownerBinding.localFingerprint,
      ownerRemoteCertificate: ownerBinding.remoteFingerprint,
      guestNonce,
      ownerNonce,
      capabilities: parsed.claims.capabilities,
      issuedAt: parsed.claims.issuedAt,
      expiresAt: parsed.claims.expiresAt,
    };
    const transcriptBytes = encodePairingTranscript(transcript);
    const ownerSignature = await signPeerIdentity(
      owner,
      "pairing.owner-challenge.v1",
      transcriptBytes,
      cryptoProvider,
    );
    stage = "send-owner-challenge";
    await sendAuthMessage(
      connection,
      "challenge",
      {
        kind: "owner-challenge",
        transcript: transcript as unknown as ProtocolValue,
        ownerPublicKey: owner.publicKeySpki,
        ownerSignature,
      },
      cryptoProvider,
    );

    stage = "receive-guest-proof";
    const guestProof = await readAuthMessage(connection, timeoutMs);
    if (guestProof.phase !== "proof") throw pairingError("invalid-handshake");
    const guestProofPayload = objectPayload(guestProof.payload);
    assertExactKeys(guestProofPayload, [
      "kind",
      "signature",
      "capabilityProof",
    ]);
    if (guestProofPayload.kind !== "guest-proof")
      throw pairingError("invalid-handshake");
    const guestSignature = byteField(guestProofPayload.signature, 128);
    const capabilityProof = byteField(guestProofPayload.capabilityProof, 32);
    stage = "verify-guest-proof";
    if (
      !(await verifyPeerIdentitySignature(
        guest,
        "pairing.guest-proof.v1",
        transcriptBytes,
        guestSignature,
        cryptoProvider,
      ))
    ) {
      throw pairingError("invalid-proof");
    }
    if (
      !(await verifyCapabilityProof(
        parsed.claims.secret,
        transcriptBytes,
        capabilityProof,
        cryptoProvider,
      ))
    ) {
      throw pairingError("invalid-proof");
    }
    assertInvitationActive(record);

    const ownerProofBytes = ownerProofBytesFor(transcriptBytes, guestSignature);
    const finalOwnerSignature = await signPeerIdentity(
      owner,
      "pairing.owner-proof.v1",
      ownerProofBytes,
      cryptoProvider,
    );
    stage = "send-owner-proof";
    await sendAuthMessage(
      connection,
      "proof",
      {
        kind: "owner-proof",
        signature: finalOwnerSignature,
      },
      cryptoProvider,
    );

    stage = "receive-guest-ack";
    const guestAck = await readAuthMessage(connection, timeoutMs);
    if (guestAck.phase !== "proof") throw pairingError("invalid-handshake");
    const ackPayload = objectPayload(guestAck.payload);
    assertExactKeys(ackPayload, ["kind", "signature"]);
    if (ackPayload.kind !== "guest-ack")
      throw pairingError("invalid-handshake");
    const ackSignature = byteField(ackPayload.signature, 128);
    stage = "verify-guest-ack";
    if (
      !(await verifyPeerIdentitySignature(
        guest,
        "pairing.guest-ack.v1",
        ownerProofBytes,
        ackSignature,
        cryptoProvider,
      ))
    ) {
      throw pairingError("invalid-proof");
    }
    assertInvitationActive(record);
    record.consumed = true;
    record.pendingConnections.delete(connection);
    record.activeConnections.add(connection);
    stage = "create-owner-session";
    return createSession(
      connection,
      guest.fingerprint,
      record,
      options.resourceBudget,
    );
  } catch (error) {
    record.pendingConnections.delete(connection);
    await connection.disconnect("Peer authentication failed");
    if (error instanceof PairingError) {
      if (error.stage) throw error;
      throw pairingError(error.code, stage);
    }
    if (error instanceof WebRTCChannelBindingError) {
      throw pairingError(error.code, `channel-binding/${error.code}`);
    }
    throw pairingError("authentication-failed", stage);
  }
}

/** Run the invited peer side of the mutual browser pairing exchange. */
export async function acceptPairingInvitation(
  connection: TransportConnection,
  guest: PeerIdentity,
  invitationToken: string,
  options: PairingOptions = {},
): Promise<AuthenticatedPeerSession> {
  const cryptoProvider = options.crypto ?? globalThis.crypto;
  const timeoutMs = readTimeout(options.timeoutMs);
  let stage = "verify-invitation";
  try {
    const parsed = await parseInvitation(invitationToken, cryptoProvider);
    if (
      parsed.claims.expectedPeerFingerprint &&
      parsed.claims.expectedPeerFingerprint !== guest.fingerprint
    ) {
      throw pairingError("wrong-peer");
    }
    stage = "channel-binding";
    const guestBinding = await readWebRTCChannelBinding(connection);
    const guestNonce = randomBytes(32, cryptoProvider);
    stage = "send-guest-hello";
    await sendAuthMessage(
      connection,
      "challenge",
      {
        kind: "guest-hello",
        invitation: invitationToken,
        guestFingerprint: guest.fingerprint,
        guestPublicKey: guest.publicKeySpki,
        guestNonce,
        guestLocalCertificate: guestBinding.localFingerprint,
        guestRemoteCertificate: guestBinding.remoteFingerprint,
      },
      cryptoProvider,
    );

    stage = "receive-owner-challenge";
    const ownerChallenge = await readAuthMessage(connection, timeoutMs);
    if (ownerChallenge.phase !== "challenge")
      throw pairingError("invalid-handshake");
    const challengePayload = objectPayload(ownerChallenge.payload);
    assertExactKeys(challengePayload, [
      "kind",
      "transcript",
      "ownerPublicKey",
      "ownerSignature",
    ]);
    if (challengePayload.kind !== "owner-challenge")
      throw pairingError("invalid-handshake");
    const transcript = parseTranscript(challengePayload.transcript);
    stage = "validate-owner-identity";
    const owner = await importPeerPublicIdentity(
      byteField(challengePayload.ownerPublicKey, 512),
      cryptoProvider,
    );
    if (
      owner.fingerprint !== parsed.claims.issuerFingerprint ||
      owner.fingerprint !== transcript.ownerFingerprint ||
      transcript.guestFingerprint !== guest.fingerprint ||
      transcript.invitationId !== parsed.claims.invitationId ||
      !isIdentityFingerprint(transcript.guestFingerprint) ||
      !isIdentityFingerprint(transcript.ownerFingerprint)
    )
      throw pairingError("wrong-peer");
    if (!equalBytes(transcript.guestNonce, guestNonce))
      throw pairingError("invalid-handshake");
    if (
      !sameCapabilities(transcript.capabilities, parsed.claims.capabilities) ||
      transcript.expiresAt !== parsed.claims.expiresAt ||
      transcript.issuedAt !== parsed.claims.issuedAt
    ) {
      throw pairingError("invalid-handshake");
    }
    verifyReciprocalBinding(
      guestBinding,
      transcript.ownerLocalCertificate,
      transcript.ownerRemoteCertificate,
    );
    if (
      transcript.guestLocalCertificate !== guestBinding.localFingerprint ||
      transcript.guestRemoteCertificate !== guestBinding.remoteFingerprint
    )
      throw pairingError("wrong-connection");
    stage = "verify-owner-challenge";
    const transcriptBytes = encodePairingTranscript(transcript);
    const ownerChallengeSignature = byteField(
      challengePayload.ownerSignature,
      128,
    );
    if (
      !(await verifyPeerIdentitySignature(
        owner,
        "pairing.owner-challenge.v1",
        transcriptBytes,
        ownerChallengeSignature,
        cryptoProvider,
      ))
    ) {
      throw pairingError("invalid-proof");
    }
    stage = "create-guest-proof";
    const guestSignature = await signPeerIdentity(
      guest,
      "pairing.guest-proof.v1",
      transcriptBytes,
      cryptoProvider,
    );
    const capabilityProof = await createCapabilityProof(
      parsed.claims.secret,
      transcriptBytes,
      cryptoProvider,
    );
    stage = "send-guest-proof";
    await sendAuthMessage(
      connection,
      "proof",
      {
        kind: "guest-proof",
        signature: guestSignature,
        capabilityProof,
      },
      cryptoProvider,
    );

    stage = "receive-owner-proof";
    const ownerProof = await readAuthMessage(connection, timeoutMs);
    if (ownerProof.phase !== "proof") throw pairingError("invalid-handshake");
    const ownerProofPayload = objectPayload(ownerProof.payload);
    assertExactKeys(ownerProofPayload, ["kind", "signature"]);
    if (ownerProofPayload.kind !== "owner-proof")
      throw pairingError("invalid-handshake");
    const ownerProofBytes = ownerProofBytesFor(transcriptBytes, guestSignature);
    const finalOwnerSignature = byteField(ownerProofPayload.signature, 128);
    stage = "verify-owner-proof";
    if (
      !(await verifyPeerIdentitySignature(
        owner,
        "pairing.owner-proof.v1",
        ownerProofBytes,
        finalOwnerSignature,
        cryptoProvider,
      ))
    ) {
      throw pairingError("invalid-proof");
    }
    const guestAckSignature = await signPeerIdentity(
      guest,
      "pairing.guest-ack.v1",
      ownerProofBytes,
      cryptoProvider,
    );
    stage = "send-guest-ack";
    await sendAuthMessage(
      connection,
      "proof",
      {
        kind: "guest-ack",
        signature: guestAckSignature,
      },
      cryptoProvider,
    );
    const record: InvitationRecord = {
      token: invitationToken,
      expiresAt: parsed.claims.expiresAt,
      capabilities: new Set(parsed.claims.capabilities),
      activeConnections: new Set(),
      pendingConnections: new Set(),
      revoked: false,
      consumed: false,
    };
    stage = "create-guest-session";
    return createSession(
      connection,
      owner.fingerprint,
      record,
      options.resourceBudget,
    );
  } catch (error) {
    await connection.disconnect("Peer authentication failed");
    if (error instanceof PairingError) {
      if (error.stage) throw error;
      throw pairingError(error.code, stage);
    }
    if (error instanceof WebRTCChannelBindingError) {
      throw pairingError(error.code, `channel-binding/${error.code}`);
    }
    throw pairingError("authentication-failed", stage);
  }
}

export class PairingError extends Error {
  /** Fixed handshake failure stage; contains no invitation or peer data. */
  constructor(
    readonly code: string,
    readonly stage?: string,
  ) {
    super("Peer authentication failed");
    this.name = "PairingError";
  }
}

function createSession(
  connection: TransportConnection,
  remoteFingerprint: string,
  record: InvitationRecord,
  resourceBudget?: ResourceBudgetContext,
): AuthenticatedPeerSession {
  resourceBudget?.bindConnectionIdentity(connection, remoteFingerprint);
  let closed = false;
  let disconnected =
    connection.state === "disconnected" || connection.state === "failed";
  const unsubscribe: Unsubscribe = connection.onStateChange((change) => {
    if (change.state === "disconnected" || change.state === "failed")
      disconnected = true;
  });
  const getState = (): AuthenticatedPeerSession["state"] => {
    if (record.revoked) return "revoked";
    if (disconnected || closed) return "disconnected";
    if (Date.now() >= record.expiresAt) return "expired";
    return "authorized";
  };
  const capabilities = Object.freeze([...record.capabilities].sort());
  const session: AuthenticatedPeerSession = {
    remoteIdentityFingerprint: remoteFingerprint,
    capabilities,
    get state() {
      return getState();
    },
    isAuthorized(capability) {
      return (
        typeof capability === "string" &&
        record.capabilities.has(capability) &&
        getState() === "authorized"
      );
    },
    assertAuthorized(capability) {
      if (!this.isAuthorized(capability)) throw pairingError("not-authorized");
    },
    async close() {
      if (closed) return;
      closed = true;
      unsubscribe();
      await connection.disconnect("Authenticated session closed");
      resourceBudget?.releaseConnection(connection);
    },
  };
  authenticatedSessions.add(session);
  authenticatedSessionConnections.set(session, connection);
  return session;
}

async function parseInvitation(
  token: string,
  cryptoProvider: Crypto,
): Promise<ParsedInvitation> {
  if (
    typeof token !== "string" ||
    token.length === 0 ||
    token.length > 60_000
  ) {
    throw pairingError("invalid-invitation");
  }
  let envelope: ProtocolEnvelope;
  try {
    envelope = decodeEnvelope(fromBase64Url(token));
  } catch {
    throw pairingError("invalid-invitation");
  }
  if (
    envelope.type !== "authenticate" ||
    envelope.phase !== "challenge" ||
    envelope.id !== "invitation-v1"
  ) {
    throw pairingError("invalid-invitation");
  }
  const payload = objectPayload(envelope.payload);
  assertExactKeys(payload, ["kind", "purpose", "claims", "signature"]);
  if (
    payload.kind !== "invitation" ||
    payload.purpose !== "infrazero.invitation.v1"
  ) {
    throw pairingError("invalid-invitation");
  }
  const claims = parseInvitationClaims(payload.claims);
  const signature = byteField(payload.signature, 128);
  const issuer = await importPeerPublicIdentity(
    claims.issuerPublicKey,
    cryptoProvider,
  );
  if (issuer.fingerprint !== claims.issuerFingerprint)
    throw pairingError("invalid-invitation");
  if (
    !(await verifyPeerIdentitySignature(
      issuer,
      invitationPurpose,
      invitationClaimsBytes(claims),
      signature,
      cryptoProvider,
    ))
  ) {
    throw pairingError("invalid-invitation");
  }
  if (claims.issuedAt > Date.now() || claims.expiresAt <= Date.now())
    throw pairingError("expired-invitation");
  return { claims, signature, token, issuer };
}

function encodeInvitationToken(
  claims: InvitationClaims,
  signature: Uint8Array,
): string {
  const envelope: ProtocolEnvelope = {
    version: 1,
    type: "authenticate",
    id: "invitation-v1",
    phase: "challenge",
    payload: {
      kind: "invitation",
      purpose: "infrazero.invitation.v1",
      claims: claims as unknown as ProtocolValue,
      signature,
    },
  };
  return toBase64Url(encodeEnvelope(envelope));
}

function invitationClaimsBytes(claims: InvitationClaims): Uint8Array {
  return encodeEnvelope({
    version: 1,
    type: "event",
    id: "invitation-claims-v1",
    name: "infrazero.invitation.v1",
    payload: claims as unknown as ProtocolValue,
  });
}

function parseInvitationClaims(
  value: ProtocolValue | undefined,
): InvitationClaims {
  const input = objectPayload(value);
  assertExactKeys(
    input,
    [
      "invitationId",
      "issuerFingerprint",
      "issuerPublicKey",
      "capabilities",
      "issuedAt",
      "expiresAt",
      "secret",
    ],
    ["expectedPeerFingerprint"],
  );
  const invitationId = stringField(input.invitationId);
  const issuerFingerprint = stringField(input.issuerFingerprint);
  const issuerPublicKey = byteField(input.issuerPublicKey, 512);
  const secret = byteField(input.secret, 32);
  const issuedAt = numberField(input.issuedAt);
  const expiresAt = numberField(input.expiresAt);
  const capabilities = stringArray(input.capabilities);
  validateCapabilities(capabilities);
  const expected = input.expectedPeerFingerprint;
  if (
    expected !== undefined &&
    (typeof expected !== "string" || !isIdentityFingerprint(expected))
  ) {
    throw pairingError("invalid-invitation");
  }
  if (
    secret.byteLength !== 32 ||
    !/^[A-Za-z0-9_-]{20,32}$/.test(invitationId) ||
    !isIdentityFingerprint(issuerFingerprint) ||
    !Number.isSafeInteger(issuedAt) ||
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= issuedAt
  ) {
    throw pairingError("invalid-invitation");
  }
  return {
    invitationId,
    issuerFingerprint,
    issuerPublicKey,
    ...(expected === undefined ? {} : { expectedPeerFingerprint: expected }),
    capabilities: [...capabilities].sort(),
    issuedAt,
    expiresAt,
    secret,
  };
}

function parseTranscript(value: ProtocolValue | undefined): Transcript {
  const input = objectPayload(value);
  assertExactKeys(input, [
    "invitationId",
    "protocolVersion",
    "guestFingerprint",
    "ownerFingerprint",
    "guestLocalCertificate",
    "guestRemoteCertificate",
    "ownerLocalCertificate",
    "ownerRemoteCertificate",
    "guestNonce",
    "ownerNonce",
    "capabilities",
    "issuedAt",
    "expiresAt",
  ]);
  const transcript: Transcript = {
    invitationId: stringField(input.invitationId),
    protocolVersion: numberField(input.protocolVersion) as 1,
    guestFingerprint: stringField(input.guestFingerprint),
    ownerFingerprint: stringField(input.ownerFingerprint),
    guestLocalCertificate: stringField(input.guestLocalCertificate),
    guestRemoteCertificate: stringField(input.guestRemoteCertificate),
    ownerLocalCertificate: stringField(input.ownerLocalCertificate),
    ownerRemoteCertificate: stringField(input.ownerRemoteCertificate),
    guestNonce: byteField(input.guestNonce, 32),
    ownerNonce: byteField(input.ownerNonce, 32),
    capabilities: stringArray(input.capabilities),
    issuedAt: numberField(input.issuedAt),
    expiresAt: numberField(input.expiresAt),
  };
  if (transcript.protocolVersion !== 1 || transcript.expiresAt <= Date.now())
    throw pairingError("expired-invitation");
  if (
    !isIdentityFingerprint(transcript.guestFingerprint) ||
    !isIdentityFingerprint(transcript.ownerFingerprint)
  ) {
    throw pairingError("invalid-handshake");
  }
  for (const fingerprint of [
    transcript.guestLocalCertificate,
    transcript.guestRemoteCertificate,
    transcript.ownerLocalCertificate,
    transcript.ownerRemoteCertificate,
  ]) {
    if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fingerprint))
      throw pairingError("invalid-handshake");
  }
  if (
    transcript.guestNonce.byteLength !== 32 ||
    transcript.ownerNonce.byteLength !== 32
  ) {
    throw pairingError("invalid-handshake");
  }
  validateCapabilities(transcript.capabilities);
  return transcript;
}

export function encodePairingTranscript(transcript: Transcript): Uint8Array {
  return encodeEnvelope({
    version: 1,
    type: "event",
    id: "pairing-transcript-v1",
    name: "infrazero.pairing.transcript.v1",
    payload: transcript as unknown as ProtocolValue,
  });
}

function ownerProofBytesFor(
  transcriptBytes: Uint8Array,
  guestSignature: Uint8Array,
): Uint8Array {
  return encodeEnvelope({
    version: 1,
    type: "event",
    id: "pairing-owner-proof-v1",
    name: "infrazero.pairing.owner-proof.v1",
    payload: { transcript: transcriptBytes, guestSignature },
  });
}

async function createCapabilityProof(
  secret: Uint8Array,
  transcript: Uint8Array,
  cryptoProvider: Crypto,
): Promise<Uint8Array> {
  const key = await cryptoProvider.subtle.importKey(
    "raw",
    asArrayBuffer(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(
    await cryptoProvider.subtle.sign(
      "HMAC",
      key,
      asArrayBuffer(domainSeparatedBytes("pairing.capability.v1", transcript)),
    ),
  );
}

async function verifyCapabilityProof(
  secret: Uint8Array,
  transcript: Uint8Array,
  proof: Uint8Array,
  cryptoProvider: Crypto,
): Promise<boolean> {
  const key = await cryptoProvider.subtle.importKey(
    "raw",
    asArrayBuffer(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return cryptoProvider.subtle.verify(
    "HMAC",
    key,
    asArrayBuffer(proof),
    asArrayBuffer(domainSeparatedBytes("pairing.capability.v1", transcript)),
  );
}

async function sendAuthMessage(
  connection: TransportConnection,
  phase: "challenge" | "proof",
  payload: ProtocolValue,
  cryptoProvider: Crypto,
): Promise<void> {
  await connection.send(
    encodeEnvelope({
      version: 1,
      type: "authenticate",
      id: toBase64Url(randomBytes(16, cryptoProvider)),
      phase,
      payload,
    }),
  );
}

function readAuthMessage(
  connection: TransportConnection,
  timeoutMs: number,
): Promise<Extract<ProtocolEnvelope, { type: "authenticate" }>> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (
      error?: Error,
      envelope?: Extract<ProtocolEnvelope, { type: "authenticate" }>,
    ): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsubscribeMessage();
      unsubscribeState();
      if (error) reject(error);
      else if (envelope) resolve(envelope);
      else reject(pairingError("invalid-handshake"));
    };
    const timer = setTimeout(() => finish(pairingError("timeout")), timeoutMs);
    const unsubscribeMessage = connection.onMessage((bytes) => {
      try {
        const envelope = decodeEnvelope(bytes);
        if (envelope.type !== "authenticate")
          throw pairingError("invalid-handshake");
        finish(undefined, envelope);
      } catch {
        finish(pairingError("invalid-handshake"));
      }
    });
    const unsubscribeState = connection.onStateChange((change) => {
      if (change.state === "disconnected" || change.state === "failed")
        finish(pairingError("disconnected"));
    });
    if (connection.state !== "connected") finish(pairingError("disconnected"));
  });
}

function verifyReciprocalBinding(
  local: {
    readonly localFingerprint: string;
    readonly remoteFingerprint: string;
  },
  claimedLocalFingerprint: string,
  claimedRemoteFingerprint: string,
): void {
  if (
    claimedLocalFingerprint !== local.remoteFingerprint ||
    claimedRemoteFingerprint !== local.localFingerprint
  ) {
    throw pairingError("wrong-connection");
  }
}

function objectPayload(
  value: unknown,
): Record<string, ProtocolValue | undefined> {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    value instanceof Uint8Array
  ) {
    throw pairingError("invalid-handshake");
  }
  return value as Record<string, ProtocolValue | undefined>;
}

function assertExactKeys(
  value: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[] = [],
): void {
  const permitted = new Set([...required, ...optional]);
  if (
    required.some((key) => !Object.hasOwn(value, key)) ||
    Object.keys(value).some((key) => !permitted.has(key))
  ) {
    throw pairingError("invalid-handshake");
  }
}

function stringField(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 128)
    throw pairingError("invalid-handshake");
  return value;
}

function numberField(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value))
    throw pairingError("invalid-handshake");
  return value;
}

function byteField(value: unknown, maxBytes: number): Uint8Array {
  if (
    !(value instanceof Uint8Array) ||
    value.byteLength === 0 ||
    value.byteLength > maxBytes
  )
    throw pairingError("invalid-handshake");
  return value.slice();
}

function stringArray(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    value.length > maxCapabilities ||
    value.some((item) => typeof item !== "string")
  ) {
    throw pairingError("invalid-handshake");
  }
  return value as string[];
}

function validateCapabilities(capabilities: readonly string[]): void {
  if (
    !Array.isArray(capabilities) ||
    capabilities.length === 0 ||
    capabilities.length > maxCapabilities
  ) {
    throw new RangeError(
      `capabilities must contain between 1 and ${maxCapabilities} entries`,
    );
  }
  const seen = new Set<string>();
  for (const capability of capabilities) {
    if (
      typeof capability !== "string" ||
      capability.length === 0 ||
      capability.length > 128 ||
      containsControlCharacters(capability)
    ) {
      throw new TypeError(
        "capability entries must be non-empty printable strings of at most 128 characters",
      );
    }
    if (seen.has(capability))
      throw new TypeError("capabilities must be unique");
    seen.add(capability);
  }
}

function containsControlCharacters(value: string): boolean {
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    if (codePoint < 0x20 || codePoint === 0x7f) return true;
  }
  return false;
}

function sameCapabilities(a: readonly string[], b: readonly string[]): boolean {
  return (
    a.length === b.length &&
    [...a].sort().every((value, index) => value === [...b].sort()[index])
  );
}

function isIdentityFingerprint(value: string): boolean {
  return /^spki-sha256:[0-9A-F]{64}$/.test(value);
}

function assertInvitationActive(record: InvitationRecord): void {
  if (record.revoked) throw pairingError("revoked-invitation");
  if (record.consumed) throw pairingError("consumed-invitation");
  if (Date.now() >= record.expiresAt) throw pairingError("expired-invitation");
}

function readTimeout(value: number | undefined): number {
  const timeout = value ?? 15_000;
  if (!Number.isSafeInteger(timeout) || timeout < 100 || timeout > 120_000) {
    throw new RangeError("timeoutMs must be an integer between 100 and 120000");
  }
  return timeout;
}

function randomBytes(length: number, cryptoProvider: Crypto): Uint8Array {
  return cryptoProvider.getRandomValues(new Uint8Array(length));
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw pairingError("invalid-invitation");
  const padded =
    value.replaceAll("-", "+").replaceAll("_", "/") +
    "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  if (toBase64Url(bytes) !== value) throw pairingError("invalid-invitation");
  return bytes;
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  let difference = 0;
  for (let index = 0; index < a.byteLength; index += 1)
    difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
  return difference === 0;
}

function asArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer as ArrayBuffer;
}

function pairingError(code: string, stage?: string): PairingError {
  return new PairingError(code, stage);
}
