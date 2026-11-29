if (typeof Bare !== "undefined") {
  await import("bare-crypto/global");
  await import("bare-encoding/global");
}
console.log(
  "runtime",
  typeof Bare !== "undefined" ? "Bare" : "Node",
  "TextEncoder",
  typeof TextEncoder,
  "crypto",
  typeof crypto,
);
try {
  const {
    createPeerIdentity,
    signPeerIdentity,
    importPeerPublicIdentity,
    verifyPeerIdentitySignature,
  } = await import("./dist/identity.js");
  const identity = await createPeerIdentity();
  const msg = new TextEncoder().encode("InfraZero identity compatibility");
  const sig = await signPeerIdentity(identity, "test", msg);
  const pub = await importPeerPublicIdentity(identity.publicKeySpki);
  const valid = await verifyPeerIdentitySignature(pub, "test", msg, sig);
  console.log(
    JSON.stringify({
      publicKeyBytes: identity.publicKeySpki.length,
      signatureBytes: sig.length,
      valid,
    }),
  );
} catch (e) {
  console.log(
    JSON.stringify({
      name: e.name,
      code: e.code,
      message: e.message,
      stack: e.stack,
    }),
  );
}
