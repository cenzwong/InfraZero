---
id: TASK-050
title: Expand browser security and identity lifecycle regressions
priority: high
created: 2026-11-28
depends_on: [TASK-012, TASK-043, TASK-044]
labels: [P4, E4.2, security, browser, identity]
---

# Goal

Complete the missing browser regression evidence for identity and credential rotation, disconnect/reconnect, replay, expiry/revocation, live-certificate binding and unauthorized non-dispatch.

# Context

TASK-012 and TASK-043 cover the original pairing flow, replay and active-SDP/live-certificate mismatch/missing-certificate cases. The security review still identifies lifecycle and rotation evidence gaps. SR-02 requires the exact connection-bound session to become unusable after disconnect/reconnect or key rotation, with new proof before further RPC.

Relevant findings: SR-02, SEC-01 through SEC-04. References: TASK-012, TASK-043, TASK-044, [ADR-007](../../docs/decisions/ADR-007-browser-webrtc-authentication-binding.md), and [SECURITY.md](../../docs/SECURITY.md).

# Scope

- Audit existing `tests/pairing.test.ts`, `tests/webrtc-peer.test.ts`, `tests/remote-calculator-integration.test.ts`, and `tests/browser/pairing.html` before adding coverage.
- Add focused tests for initial mutual authentication, replay rejection, invitation/session expiry and revocation, identity key rotation, disconnect/reconnect requiring fresh authentication, and handler non-dispatch for every denied case.
- Retain and cross-link TASK-043 fingerprint mismatch and missing-certificate tests; do not duplicate them without closing a documented coverage gap.
- Run the public browser security harness on exact Chrome Stable and Safari versions available for the supported matrix. If a stable channel/device is unavailable, record the exact blocker and do not relabel Canary as Stable.
- Update ADR-007, SECURITY.md, BROWSER-MATRIX.md, SECURITY-REVIEW.md and release checklist with tested combinations and untested gaps.

## Non-goals

- Do not accept ADR-007 or self-certify the independent security review.
- Do not claim supported browser ranges from a single build or same-host run.

# Acceptance Criteria

- [x] Every currently required lifecycle case has a regression and demonstrates zero unauthorized handler dispatch; replay, expiry, revocation, rejected certificate/proof and unauthorized RPC cases are represented in the browser harness.
- [x] Rotation/reconnect tests prove old sessions cannot authorize a new connection and fresh pairing is required.
- [x] Exact stable Chrome and Safari lifecycle passes are recorded. Chrome Stable 158.0.8127.89 passed the rebuilt harness on 2026-11-29. Safari 27.0.1 passed on 2026-11-28.
- [x] Existing Safari TASK-043 fail-closed certificate binding remains intact and its missing/mismatched certificate cases remain in the harness.
- [x] `mise exec -- pnpm check` passes (format, lint, typecheck, build, 21 files / 142 tests on 2026-11-29); Safari 27.0.1 browser harness result and tested limits are recorded below.
- [x] ADR-007 remains proposed pending independent review and complete supported-set evidence.

# Implementation Notes

Prefer deterministic unit/integration cases for exhaustive failure states and browser harness cases for WebRTC certificate and lifecycle behavior. Tests do not substitute for the external independent review.

# Validation

- `mise exec -- pnpm check` — required.
- Run `tests/browser/pairing.html` in the exact stable Chrome/Safari builds available and preserve visible harness result evidence.
- Report separate local, physical-device and cross-network evidence; do not infer one from another.

## Current implementation and evidence

- Added identity rotation and reconnect lifecycle cases to `tests/browser/pairing.html`. The previous invitation, bound to the pre-rotation guest identity, is rejected; a new invitation authenticates the rotated identity. After disconnect, the old session is invalid and a fresh invitation/session is required before RPC succeeds.
- `mise exec -- pnpm check` — **passed 2026-11-28**: format, lint, typecheck, build, 16 Vitest files / 101 tests. Node.js 26.13.1, pnpm 12.23.0.
- Browser harness — **PASS, Safari 27.0.1 and Chrome Canary 160** on 2026-11-28, user agent `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0.1 Safari/605.1.15`; local loopback static server at `127.0.0.1:4183`. Result asserted mutual identity/channel binding, revocation, expiry, rotated identity requiring fresh invitation, reconnect requiring fresh authenticated session, authenticated RPC, unauthorized RPC rejection before dispatch, bounded RPC behavior, cancellation/error cleanup, and all listed rejected replay/proof/certificate cases. Local manual SDP, `iceServers: []`, same host/browser. No physical-device or cross-network test.
- Chrome Stable was not present in the available application inventory (Google Chrome Canary and Safari were present). Canary results are not counted as Stable. Both exact browser user agents and the local configuration are recorded in the browser matrix. The loopback runs are local security regressions only; no broad browser support claim follows.
## Chrome Stable verification — 2026-11-29

- Downloaded Google's official macOS stable disk image, copied the application into a temporary directory and verified it with `codesign --verify --strict --verbose=3`. The direct binary version and Chrome DevTools both identified Chrome 158.0.8127.89. The app was run with a fresh temporary headless profile on macOS 27.0.1 (26A434), arm64.
- `mise exec -- pnpm check` passed formatting, lint, typecheck, build, and 21 Vitest files / 142 tests. The sandboxed dependency fetch could not resolve npm. Running with local store access surfaced three existing formatting errors in the Bare probes; formatting only those files restored the check. Lint reported three informational diagnostics in the optional Linux probes.
- After that build, served `tests/browser/pairing.html` using `python3 -m http.server 4183 --bind 127.0.0.1`. Chrome's loopback DevTools session captured `#result` as **PASS**, with `isSecureContext=true`, local SDP and `iceServers: []`. The result confirmed runtime-local budgets, dedicated authenticated transfer, identity storage reopen, mutual binding, rotation, reconnect, revocation, expiry, authenticated RPC, unauthorized non-dispatch, bounded RPC, cancellation and cleanup, and all 16 listed replay/proof/certificate/handshake rejection cases.
- User agent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36`. Harness SHA-256 `d8f7f53192e8bb03b5da71f78742146bb74090e9a2170205d3054185163f264c`. Browser evidence is local workspace lifecycle coverage. The packed stable-browser consumer and physical network matrix remain release-candidate work. Independent review remains TASK-053.
