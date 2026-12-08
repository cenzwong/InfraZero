---
id: TASK-043
title: Diagnose and resolve packed Safari pairing failure
priority: high
created: 2026-11-28
depends_on: [TASK-021]
labels: [P4, E4.2, browser, security, compatibility]
---

# Goal

Determine why the packed InfraZero Remote Calculator failed peer authentication in Safari 27.0.1 and either fix the InfraZero defect or establish a precise, evidence-backed Safari support boundary.

# Context

The original exact `infrazero@0.1.0` packed consumer loaded in two Safari 27.0.1 tabs on macOS 27.0.1 (26A434), arm64. The invitation verified and the manually exchanged offer/answer were applied, then the guest failed authentication. A bounded code/stage diagnostic localized the first run to the transport stats cross-check and a second run to `remote-certificate-id-missing`. The browser API exposes `RTCTransportStats.remoteCertificateId` as optional; WebKit has a recorded conformance failure for this field. See the [browser matrix](../../docs/BROWSER-MATRIX.md), [channel-binding ADR](../../docs/decisions/ADR-007-browser-webrtc-authentication-binding.md), and [WebKit issue 289121](https://bugs.webkit.org/show_bug.cgi?id=289121).

The pairing code binds authentication to the live WebRTC DTLS certificate fingerprints. Do not relax or bypass that security check to make Safari pass. Invitation tokens, SDP, signatures, identity keys and raw protocol messages must not be added to diagnostics.

# Scope

- Inspect `src/pairing.ts`, `src/webrtc-peer.ts`, the Remote Calculator demo, existing pairing regressions, and the exact packed-consumer artifact/reproduction notes.
- Add only a bounded local diagnostic that reveals a documented fixed `PairingError.code` and the relevant pairing stage. Keep all bearer tokens, SDP, keys, signatures, raw payloads and peer fingerprints out of the log.
- Reproduce the exact Safari failure and identify the failing stage. If InfraZero has a defect, make the smallest safe fix and add focused regressions that preserve live channel binding and fail-closed behavior.
- Rebuild and test the packed consumer in Safari. If Safari cannot satisfy a required browser API or platform invariant, record the supporting evidence, retain fail-closed authentication, and mark the exact Safari path unsupported pending a future compatible implementation.
- Update the browser matrix, security/release evidence and this task with exact browser, OS, artifact, commands and observed result. Do not change package identity, license, release approval, supported-browser promises or M5 decisions.

# Acceptance Criteria

- [x] The Safari failure is reproduced and localized to a specific pairing stage/error code, or to a verified browser/platform limitation.
- [x] The InfraZero defect is fixed with focused regressions; authentication still binds the live remote DTLS certificate to the negotiated SDP fingerprint and fails closed on mismatch or missing/ambiguous fingerprints.
- [x] The rebuilt packed artifact completes authenticated two-context Safari and Chrome flows; no browser support promise is broadened.
- [x] The demo diagnostic exposes only fixed error identifiers/stage labels and does not disclose invitation tokens, SDP, keys, signatures, raw payloads or peer fingerprints.
- [x] Existing package checks pass and no unrelated package/runtime dependencies were added.

# Implementation Notes

Source reference is InfraZero's current `src/` implementation. No PocketDB, Node.js headless, Bare Runtime, Pear, or Holepunch work is in scope. Prefer a temporary isolated diagnostic branch in the demo; retain it only if it is useful, bounded, and passes the secret-redaction criterion.

# Validation

- `mise exec -- pnpm check` — PASS after final source change: format, lint, typecheck, TypeScript build; 16 test files / 99 tests passed.
- `mise exec -- pnpm pack --pack-destination /private/tmp/infrazero-task043-instrumented.d1ZttS/artifacts` — PASS for `infrazero@0.1.0`; tarball SHA-256 `cb761a81f5a8617ad7a9627483780fb805e74c846660ef3ccffe6c090a655d21`.
- Installed that tarball in the isolated consumer, bundled `remote-calculator.js` with esbuild `0.28.2` (`106.1kb`), and served it from `127.0.0.1:4180`.
- Safari `27.0.1` / macOS `27.0.1 (26A434)` / arm64 — PASS: invitation verified; manual SDP offer/answer exchanged; both peers authenticated with the expected `calculator.events` and `calculator.invoke` grants; calculator RPC returned `42` and the subscribed result event arrived. The owner stopwatch displayed 32.69 seconds including manual signaling and operator time; this is not transport latency.
- Chrome Canary `160.0.8189.0` / macOS `27.0.1 (26A434)` / arm64 — PASS: same tarball and flow; both peers authenticated; RPC returned `42` and subscribed event arrived. Owner stopwatch displayed 71.19 seconds including manual signaling and operator time, over the demo's 60-second target. Pairing functionality passed; latency target did not.
- The earlier Safari failure was reproduced before the fix with `channel-binding/sctp-transport-stats-mismatch`, then `channel-binding/remote-certificate-id-missing`. The bounded diagnostics contained only fixed code/stage labels. The fix no longer requires optional stats certificate IDs: it hashes the connected DTLS remote certificate chain, verifies the remote SDP SHA-256 fingerprint against that chain, and reads the local SHA-256 fingerprint from current local SDP.
- Focused `tests/webrtc-peer.test.ts` regressions prove no `getStats()` dependency and rejection when the live remote certificate differs from remote SDP. The browser pairing harness now covers absent/ambiguous local SDP fingerprints, remote SDP/certificate mismatch, missing certificates and unavailable/closed DTLS.
- `mise exec -- pnpm build` followed by local static serving of `tests/browser/pairing.html` in Chrome Canary `160.0.8189.0` — PASS. The public-facade security harness rendered `result: PASS`, including the updated absent/ambiguous SDP fingerprint, remote certificate mismatch, missing certificate and DTLS failure cases plus its existing identity/RPC non-dispatch matrix.
- No unauthorized method, malformed frame, reconnect, second-device, public signaling, NAT traversal, relay/TURN, publication, or release approval was verified by these packed consumer runs.
