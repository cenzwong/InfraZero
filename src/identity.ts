const encoder = new TextEncoder();

export interface PeerIdentity {
  readonly publicKey: CryptoKey;
  readonly privateKey: CryptoKey;
  readonly fingerprint: string;
  readonly publicKeySpki: Uint8Array;
}

export interface PeerPublicIdentity {
  readonly publicKey: CryptoKey;
  readonly fingerprint: string;
  readonly publicKeySpki: Uint8Array;
}

/** Create an in-memory ECDSA P-256 identity with a non-extractable private key. */
export async function createPeerIdentity(
  cryptoProvider: Crypto = globalThis.crypto,
): Promise<PeerIdentity> {
  const pair = (await cryptoProvider.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const publicKeySpki = new Uint8Array(
    await cryptoProvider.subtle.exportKey("spki", pair.publicKey),
  );
  return {
    publicKey: pair.publicKey,
    privateKey: pair.privateKey,
    fingerprint: await fingerprintPublicKeyBytes(publicKeySpki, cryptoProvider),
    publicKeySpki,
  };
}

/** Import a public ECDSA P-256 identity from its SubjectPublicKeyInfo bytes. */
export async function importPeerPublicIdentity(
  publicKeySpki: Uint8Array,
  cryptoProvider: Crypto = globalThis.crypto,
): Promise<PeerPublicIdentity> {
  if (
    !(publicKeySpki instanceof Uint8Array) ||
    publicKeySpki.byteLength === 0
  ) {
    throw new TypeError("publicKeySpki must be non-empty bytes");
  }
  const ownedBytes = publicKeySpki.slice();
  const publicKey = await cryptoProvider.subtle.importKey(
    "spki",
    asArrayBuffer(ownedBytes),
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["verify"],
  );
  return {
    publicKey,
    fingerprint: await fingerprintPublicKeyBytes(ownedBytes, cryptoProvider),
    publicKeySpki: ownedBytes,
  };
}

/** Sign a domain-separated message using an InfraZero peer identity. */
export async function signPeerIdentity(
  identity: PeerIdentity,
  purpose: string,
  message: Uint8Array,
  cryptoProvider: Crypto = globalThis.crypto,
): Promise<Uint8Array> {
  validatePurpose(purpose);
  const data = domainSeparatedBytes(purpose, message);
  return new Uint8Array(
    await cryptoProvider.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      identity.privateKey,
      asArrayBuffer(data),
    ),
  );
}

/** Verify a domain-separated message against an imported or generated identity. */
export async function verifyPeerIdentitySignature(
  identity: PeerPublicIdentity,
  purpose: string,
  message: Uint8Array,
  signature: Uint8Array,
  cryptoProvider: Crypto = globalThis.crypto,
): Promise<boolean> {
  validatePurpose(purpose);
  if (!(signature instanceof Uint8Array) || signature.byteLength !== 64) {
    return false;
  }
  return cryptoProvider.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    identity.publicKey,
    asArrayBuffer(signature),
    asArrayBuffer(domainSeparatedBytes(purpose, message)),
  );
}

/** Calculate a stable, algorithm-labelled SHA-256 fingerprint for an SPKI key. */
export async function fingerprintPublicKeyBytes(
  publicKeySpki: Uint8Array,
  cryptoProvider: Crypto = globalThis.crypto,
): Promise<string> {
  const digest = new Uint8Array(
    await cryptoProvider.subtle.digest("SHA-256", asArrayBuffer(publicKeySpki)),
  );
  return `spki-sha256:${toHex(digest)}`;
}

export function domainSeparatedBytes(
  purpose: string,
  message: Uint8Array,
): Uint8Array {
  validatePurpose(purpose);
  if (!(message instanceof Uint8Array)) {
    throw new TypeError("message must be bytes");
  }
  const prefix = encoder.encode(`InfraZero\u0000${purpose}\u0000`);
  const result = new Uint8Array(prefix.byteLength + message.byteLength);
  result.set(prefix);
  result.set(message, prefix.byteLength);
  return result;
}

function validatePurpose(purpose: string): void {
  if (
    typeof purpose !== "string" ||
    purpose.length === 0 ||
    purpose.length > 96 ||
    !/^[a-z0-9][a-z0-9./-]*$/.test(purpose)
  ) {
    throw new TypeError("purpose must be a short lowercase ASCII label");
  }
}

function toHex(bytes: Uint8Array): string {
  return [...bytes]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

function asArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer as ArrayBuffer;
}
