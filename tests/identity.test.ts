import { describe, expect, it } from "vitest";
import {
  createPeerIdentity,
  domainSeparatedBytes,
  fingerprintPublicKeyBytes,
  importPeerPublicIdentity,
  signPeerIdentity,
  verifyPeerIdentitySignature,
} from "../src/identity.js";

const encoder = new TextEncoder();

function bytesFromHex(value: string): Uint8Array {
  return Uint8Array.from(value.match(/.{2}/g) ?? [], (byte) =>
    Number.parseInt(byte, 16),
  );
}

function asArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer as ArrayBuffer;
}

describe("browser peer identity primitives", () => {
  it("keeps generated private keys non-extractable and public keys exportable", async () => {
    const identity = await createPeerIdentity();
    expect(identity.privateKey.extractable).toBe(false);
    expect(identity.publicKey.extractable).toBe(true);
    expect(identity.fingerprint).toMatch(/^spki-sha256:[0-9A-F]{64}$/);
    await expect(
      crypto.subtle.exportKey("pkcs8", identity.privateKey),
    ).rejects.toThrow();
  });

  it("uses SHA-256 for a stable labelled public-key fingerprint", async () => {
    expect(await fingerprintPublicKeyBytes(encoder.encode("abc"))).toBe(
      "spki-sha256:BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD",
    );
  });

  it("verifies the RFC 6979 P-256/SHA-256 known-answer signature", async () => {
    const spki = bytesFromHex(
      "3059301306072A8648CE3D020106082A8648CE3D03010703420004" +
        "60FED4BA255A9D31C961EB74C6356D68C049B8923B61FA6CE669622E60F29FB6" +
        "7903FE1008B8BC99A41AE9E95628BC64F2F1B20C2D7E9F5177A3C294D4462299",
    );
    const identity = await importPeerPublicIdentity(spki);
    const signature = bytesFromHex(
      "F1ABB023518351CD71D881567B1EA663ED3EFCF6C5132B354F28D3B0B7D38367" +
        "019F4113742A2B14BD25926B49C649155F267E60D3814B4C0CC84250E46F0083",
    );
    expect(
      await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        identity.publicKey,
        asArrayBuffer(signature),
        asArrayBuffer(encoder.encode("test")),
      ),
    ).toBe(true);
    expect(identity.fingerprint).toMatch(/^spki-sha256:[0-9A-F]{64}$/);
  });

  it("signs/verifies domain-separated messages and rejects altered purpose or data", async () => {
    const identity = await createPeerIdentity();
    const imported = await importPeerPublicIdentity(identity.publicKeySpki);
    const message = encoder.encode("authentication transcript");
    const signature = await signPeerIdentity(
      identity,
      "pairing.proof.v1",
      message,
    );
    expect(
      await verifyPeerIdentitySignature(
        imported,
        "pairing.proof.v1",
        message,
        signature,
      ),
    ).toBe(true);
    expect(
      await verifyPeerIdentitySignature(
        imported,
        "pairing.challenge.v1",
        message,
        signature,
      ),
    ).toBe(false);
    expect(
      await verifyPeerIdentitySignature(
        imported,
        "pairing.proof.v1",
        encoder.encode("altered transcript"),
        signature,
      ),
    ).toBe(false);
  });

  it("validates domain labels and rejects malformed signatures", async () => {
    expect(() => domainSeparatedBytes("Not/valid", new Uint8Array())).toThrow();
    expect(() => domainSeparatedBytes("valid.v1", "text" as never)).toThrow();
    const identity = await createPeerIdentity();
    const imported = await importPeerPublicIdentity(identity.publicKeySpki);
    expect(
      await verifyPeerIdentitySignature(
        imported,
        "pairing.proof.v1",
        encoder.encode("message"),
        new Uint8Array(3),
      ),
    ).toBe(false);
  });
});
