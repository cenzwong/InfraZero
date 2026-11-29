if (typeof Bare !== "undefined") await import("bare-crypto/global");
try {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"],
  );
  const spki = await crypto.subtle.exportKey("spki", pair.publicKey);
  console.log(JSON.stringify({ ok: true, spki: spki.byteLength }));
} catch (e) {
  console.log(
    JSON.stringify({
      ok: false,
      name: e.name,
      code: e.code,
      message: e.message,
    }),
  );
}
