---
id: TASK-052
title: Validate reference connectivity across devices and networks
priority: critical
created: 2026-11-28
depends_on: [TASK-047, TASK-048, TASK-049, TASK-062]
labels: [P4, E4.2, browser, networking, external-validation]
---

# Goal

Validate one application-usable, provider-agnostic browser connectivity configuration across separate physical devices and different networks, including a case where direct connectivity is unavailable and an approved relay path is required.

# Context

Current packed evidence uses two tabs on one host, manual SDP and `iceServers: []`. SR-01 requires a validated reference configuration and tests across physical devices/different networks, including direct-connect failure. The core must not require a central service; the selected configuration may use an optional signaling provider and explicitly configured STUN/TURN, with privacy, availability, cost and failure assumptions recorded.

Relevant finding: SR-01. References: TASK-047–049, [ADR-003](../../docs/decisions/ADR-003-provider-boundaries.md), and [BROWSER-MATRIX.md](../../docs/BROWSER-MATRIX.md).

# Scope

- Select only a provider/configuration supported by the completed TASK-062 evidence and approved for this validation; keep manual SDP as the debugging baseline.
- Run authenticated browser pairing, RPC, event delivery, unauthorized non-dispatch, disconnect and reconnect on separate physical devices connected through different networks.
- Include one controlled case where direct connectivity fails or is blocked and verify the configured relay/TURN fallback, if that fallback is part of the selected reference configuration.
- Record exact browser stable versions, device/OS versions, networks, signaling and ICE/TURN configuration, provider dependency versions, timing methodology and failure observations.
- Document exposure/privacy and availability boundaries; do not promote the provider into a required core dependency.

## Non-goals

- Do not claim universal reachability, uptime, or support for untested networks.
- Do not deploy or publish infrastructure as part of this task.

# Acceptance Criteria

- [ ] The selected configuration completes authenticated application flows on separate physical devices and different networks.
- [ ] Direct-connect failure and configured relay fallback are exercised, or the reference configuration is explicitly deemed insufficient and the task remains blocked.
- [ ] Unauthorized calls do not dispatch; channel binding and lifecycle evidence remain passing.
- [ ] Exact topology, provider/service, ICE/TURN settings, privacy/availability assumptions and known limits are recorded in ADR-003, BROWSER-MATRIX.md, SECURITY-REVIEW.md and release docs.
- [ ] No manual-SDP or same-host result is misrepresented as this cross-network evidence.

# Implementation Notes

**External dependency:** separate physical devices, independent network paths, a selected provider configuration and controlled direct-connect/relay conditions are not available in the current recorded evidence. Do not claim this task complete until the external test environment is arranged. Independent review is a separate task.

**Provider blocker (2026-11-28):** TASK-048 and TASK-049 completed their evaluations with defer decisions. Neither provider has an approved reference configuration. TASK-062 has since produced a PeerJS signaling candidate with local pairing and transport evidence; provider approval and external network evidence remain incomplete. TASK-062 completed local channel ownership and binding work. Then arrange the separate-device/network and controlled direct-failure/relay environment. A same-host provider byte exchange is insufficient.

**Follow-up:** TASK-062's packed candidate subsequently passed local Chrome 156 transport, pairing, RPC, unauthorized rejection, reconnect and certificate-mismatch checks. It uses an optional PeerJS signaling adapter and a separate InfraZero-owned connection. This is a candidate for further evaluation, not approval of the public PeerServer, a stable-browser support set, independent security review, or separate-device/network and relay-fallback evidence.

**Owner decision (2026-11-29):** use the optional TASK-062 PeerJS adapter for testing with private signaling and TURN. The owner will conduct the two-device, different-network validation. Container runs are the engineering rehearsal. The physical run still needs the selected endpoint versions and both ICE policies, device and stable browser versions, and selected candidate types for the PeerJS and InfraZero connections. Record direct, direct-unavailable and TURN cases separately. Capture pairing, RPC, event delivery, zero unauthorized dispatch and fresh authenticated reconnect without recording credentials or raw SDP.

# Validation

- Run the chosen production-like browser flow in the stated topology and preserve exact logs/screenshots without secrets.
- Re-run relevant package and security regressions on the release-candidate revision.
- Record each negative and positive result separately; a failed direct path must not be hidden by a successful relay path.


## Private container rehearsal — 2026-11-29

Passed with Apple container CLI 1.7.1 on macOS 27.0.1 arm64. The two independent Chromium `149.0.7827.53` processes ran in one Linux arm64 Node Alpine container (Node `25.9.0`). PeerServer `peer@1.0.2` and coturn `4.19.2-r0` ran in separate Linux arm64 containers on the same private virtual subnet with no published ports. The browser loaded PeerJS `1.5.5` and the locally packed `@cenzwong/infrazero@0.1.0` (SHA-256 `c9c26400df636d93f300f1f8182a13512b589788990ff5d7968026ab4cbe8213`). Playwright Core `1.55.0` controlled both profiles. A second pass used headless Chrome Stable `158.0.8127.89` on the Mac against the same private service containers.

| Case | Observed result in both runs |
|---|---|
| Direct, `iceServers: []` | Authenticated pair, RPC and subscribed event both returned `42`. The InfraZero connection selected host/host at each peer. A raw request to a capability-protected method returned `not-authorized` with zero protected dispatches. |
| Direct candidates suppressed, no relay | Relay-only ICE with `iceServers: []` failed at both InfraZero endpoints as expected. |
| InfraZero relay after direct failure | Relay-only ICE with coturn UDP connected. Both peers selected relay/relay. A fresh invitation/session authenticated, RPC and event returned `42`, unauthorized dispatch count remained zero, and the old closed session rejected authorization. |
| Both WebRTC legs relay-only | With TURN configured independently in PeerJS and InfraZero, browser transport stats showed relay/relay at both peers on both connections. Authenticated RPC, subscribed event and unauthorized non-dispatch passed. |

Rehearsal inputs and reports are under `/private/tmp/infrazero-connectivity-lab` for the local session. The container run used `container exec infrazero-lab-browser` to run `node /lab/run.cjs <private-signaling-IP> <private-TURN-IP>` with `IZ_CHROME_PATH=/usr/bin/chromium`. The lab designated exactly its private HTTP origin a secure context for Web Crypto, supplied temporary TURN credentials and passed invitations through the test controller outside PeerJS. The first TURN startup rejected legacy coturn flags. Retrying with supported options produced the passing relay runs. The existing Podman VM reset its SSH connection during startup, so the lab used Apple container.

**Remaining release evidence:** run on the owner's two physical devices on different networks using their selected private HTTPS signaling endpoint and TURN policy. Capture exact browser/device versions, results and candidate types for both connection legs. The virtual-subnet rehearsal does not exercise production TLS, split network paths, or the selected external endpoints.
