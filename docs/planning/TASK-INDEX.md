# Task index

Live board snapshot for 2026-12-10. Task file location determines state. Current counts: backlog: 14, ready: 0, in-progress: 0, blocked: 5, done: 44, 63 total. TASK-006–015 establish the browser library and authenticated Remote Calculator; TASK-018 and TASK-033 implement bounded transfer and events; TASK-039–043 complete M4 and resolve the reproduced packed Safari pairing defect. TASK-044 completed RPC authorization linearization/cancellation regressions. TASK-045 completed the runtime-local budget contract; TASK-046 completed shared budgets with local validation. TASK-047 completed provider-neutral connectivity interfaces; TASK-048 deferred Trystero after channel ownership incompatibility; TASK-049 deferred PeerJS over shared-channel ownership; TASK-062 completed a separate-connection signaling candidate. TASK-050 passed lifecycle harnesses in Safari 27.0.1 and Chrome Stable 158.0.8127.89 with local budgets enabled. TASK-051 completed sensitive-data safeguards. TASK-052 remains open for physical cross-network evidence after its container relay rehearsal; TASK-053 needs independent security review; TASK-054 records the earlier package and license policy and declined preview; TASK-063 completes the InfraZero.js identity update and selects the single private `infrazero` package. TASK-022 is the general M5 gate. Packed local smoke and lifecycle checks do not establish supported browser ranges or physical network reachability. TASK-027 is blocked on a compatible ECDSA provider for its optional Bare evaluation. TASK-055 is paused pending authorized Pages testing and distribution review. PocketDB is downstream. No preview is approved and one cannot bypass M5.

| ID | Project / epic | Title | State | Depends on |
|---|---|---|---|---|
| TASK-001 | P0/E0.1 | [Bootstrap the minimal browser library workspace](../../board/done/TASK-001-bootstrap-minimal-browser-library-workspace.md) | done | — |
| TASK-002 | P0/E0.1 | [Acquire the pinned w3dding-frame checkout](../../board/done/TASK-002-acquire-pinned-w3dding-frame-checkout.md) | done | — |
| TASK-003 | P0/E0.1 | [Audit PocketDB extraction provenance and licenses](../../board/done/TASK-003-audit-pocketdb-extraction-provenance.md) | done | — |
| TASK-004 | P1/E1.1 | [Evaluate browser discovery adapters and signaling defaults](../../board/done/TASK-004-evaluate-browser-discovery-adapters.md) | done | — |
| TASK-005 | P1/E1.2 | [Model browser peer threats and security invariants](../../board/done/TASK-005-model-browser-peer-threats-and-invariants.md) | done | — |
| TASK-006 | P1/E1.1 | [Define transport contract and in-process adapter](../../board/done/TASK-006-define-transport-contract-and-memory-adapter.md) | done | 001 |
| TASK-007 | P1/E1.1 | [Implement first-party browser WebRTC provider](../../board/done/TASK-007-implement-first-party-browser-webrtc-provider.md) | done | 006 |
| TASK-008 | P1/E1.1 | [Build a shared transport contract suite](../../board/done/TASK-008-build-common-transport-contract-suite.md) | done | 006, 007 |
| TASK-009 | P1/E1.1 | [Record Trystero adapter decision](../../board/done/TASK-009-implement-trystero-browser-adapter.md) | done | 004, 008, 014 |
| TASK-010 | P1/E1.1 | [Record PeerJS adapter decision](../../board/done/TASK-010-implement-peerjs-browser-adapter.md) | done | 004, 008, 014 |
| TASK-011 | P1/E1.2 | [Design and implement the bounded generic message codec](../../board/done/TASK-011-design-and-implement-generic-message-codec.md) | done | 001, 005 |
| TASK-012 | P1/E1.2 | [Implement secure browser peer identity and pairing](../../board/done/TASK-012-implement-secure-browser-peer-identity-and-pairing.md) | done | 005, 007, 011, 038 |
| TASK-013 | P1/E1.3 | [Implement registered bounded RPC](../../board/done/TASK-013-implement-registered-bounded-rpc.md) | done | 008, 011, 012 |
| TASK-014 | P1/E1.3 | [Define connection lifecycle and recovery behavior](../../board/done/TASK-014-define-connection-lifecycle-and-recovery.md) | done | 013 |
| TASK-015 | P1/E1.4 | [Deliver the authenticated Remote Calculator example](../../board/done/TASK-015-deliver-hello-peer-browser-example.md) | done | 009, 010, 032, 033 |
| TASK-016 | P2/E2.1 | [Refactor PocketDB to consume InfraZero](../../board/backlog/TASK-016-preserve-pocketdb-protocol-compatibility.md) | backlog | 015, 022 |
| TASK-017 | P2/E2.2 | [Verify PocketDB migration and security regressions](../../board/backlog/TASK-017-run-pocketdb-migration-regressions.md) | backlog | 016, 030 |
| TASK-018 | P3/E3.2 | [Implement bounded binary transfer primitives](../../board/done/TASK-018-implement-bounded-binary-transfer.md) | done | 005, 011, 032 |
| TASK-019 | P3/E3.1 | [Verify the photo-frame workload as the second consumer](../../board/done/TASK-019-verify-photo-frame-second-consumer.md) | done | 002, 031, 039–042 |
| TASK-020 | P3/E3.1 | [Review abstractions across browser workloads](../../board/done/TASK-020-review-abstractions-across-browser-workloads.md) | done | 019 |
| TASK-021 | P4/E4.1 | [Verify packed artifacts in a clean browser consumer](../../board/done/TASK-021-verify-clean-browser-package-consumer.md) | done | 020, 034 |
| TASK-022 | P4/E4.2 | [Prepare browser release candidate and support evidence](../../board/blocked/TASK-022-prepare-browser-release-candidate-gates.md) | blocked | 019, 021 |
| TASK-023 | P5/E5.1 | [Evaluate optional Yjs state module](../../board/done/TASK-023-evaluate-yjs-state-module-from-consumer-evidence.md) | done | 020 |
| TASK-024 | P5/E5.2 | [Evaluate optional browser persistence modules](../../board/done/TASK-024-evaluate-browser-persistence-modules.md) | done | 020 |
| TASK-025 | P5/E5.3 | [Evaluate registered browser compute capability](../../board/done/TASK-025-evaluate-registered-browser-compute.md) | done | 020 |
| TASK-026 | P6/E6.1 | [Specify Node.js headless support after browser release](../../board/backlog/TASK-026-specify-nodejs-headless-project-after-browser-release.md) | backlog | 022 |
| TASK-027 | P7/E7.1 | [Run an isolated Bare Runtime feasibility spike](../../board/blocked/TASK-027-run-bare-runtime-feasibility-spike.md) | blocked | 011, 012, 013, 020 |
| TASK-028 | P8/E8.1 | [Evaluate Holepunch components independently of Bare](../../board/done/TASK-028-evaluate-holepunch-components-independently.md) | done | 020 |
| TASK-029 | P9/E9.1 | [Gate cross-runtime interoperability or gateway work](../../board/backlog/TASK-029-gate-cross-runtime-interoperability-or-gateway.md) | backlog | 036 |
| TASK-030 | P2/E2.2 | [Capture clean PocketDB verification baseline when migration is scheduled](../../board/backlog/TASK-030-capture-clean-donor-verification-baselines.md) | backlog | 003 |
| TASK-031 | P0/E0.1 | [Decide the photo-frame consumer source route](../../board/done/TASK-031-clarify-w3dding-frame-source-license.md) | done | — |
| TASK-032 | P1/E1.1 | [Prove Hello Peer over browser WebRTC](../../board/done/TASK-032-prove-hello-peer-over-browser-webrtc.md) | done | 008 |
| TASK-033 | P1/E1.3 | [Implement best-effort peer messaging and subscriptions](../../board/done/TASK-033-implement-authenticated-peer-events.md) | done | 014 |
| TASK-034 | P4/E4.1 | [Smoke test the first packed browser library](../../board/done/TASK-034-smoke-test-early-browser-package.md) | done | 006 |
| TASK-035 | P6/E6.1 | [Implement the foreground Node.js peer](../../board/backlog/TASK-035-implement-foreground-node-peer.md) | backlog | 026 |
| TASK-036 | P6/E6.1 | [Verify the browser-to-Node headless workflow](../../board/backlog/TASK-036-verify-browser-to-node-headless-workflow.md) | backlog | 035 |
| TASK-037 | P7/E7.1 | [Deliver an approved Bare runtime peer](../../board/backlog/TASK-037-deliver-conditional-bare-runtime-peer.md) | backlog | 027, 036 |
| TASK-038 | P1/E1.2 | [Specify browser WebRTC channel binding for authentication](../../board/done/TASK-038-specify-browser-webrtc-channel-binding.md) | done | 005, 007 |
| TASK-039 | P3/E3.1 | [Build the paired photo-frame command slice](../../board/done/TASK-039-build-paired-photo-frame-command-slice.md) | done | 015 |
| TASK-040 | P3/E3.1 | [Implement photo playlist revisions and deltas](../../board/done/TASK-040-implement-photo-playlist-model-and-deltas.md) | done | 039 |
| TASK-041 | P3/E3.2 | [Transfer and persist bounded photo assets](../../board/done/TASK-041-transfer-and-persist-photo-assets.md) | done | 018, 040 |
| TASK-042 | P3/E3.1 | [Recover photo-frame state after reconnect](../../board/done/TASK-042-recover-photo-frame-state-after-reconnect.md) | done | 039, 040, 041 |
| TASK-043 | P4/E4.2 | [Diagnose and resolve packed Safari pairing failure](../../board/done/TASK-043-diagnose-packed-safari-pairing-failure.md) | done | 021 |
| TASK-044 | P4/E4.2 | [Verify RPC authorization linearization and cooperative cancellation](../../board/done/TASK-044-verify-rpc-authorization-linearization-and-cancellation.md) | done | 013 |
| TASK-045 | P4/E4.2 | [Design the runtime-local resource budget contract](../../board/done/TASK-045-design-runtime-local-resource-budget-contract.md) | done | 013, 018, 020 |
| TASK-046 | P4/E4.2 | [Implement runtime-local identity and aggregate resource budgets](../../board/done/TASK-046-implement-runtime-local-resource-budgets.md) | done | 044, 045 |
| TASK-047 | P4/E4.2 | [Define provider-agnostic discovery and connectivity interfaces](../../board/done/TASK-047-define-provider-agnostic-connectivity-interfaces.md) | done | 006, 007, 008, 020 |
| TASK-048 | P4/E4.2 | [Evaluate Trystero as an optional discovery and signaling adapter](../../board/done/TASK-048-evaluate-trystero-optional-adapter.md) | done | 004, 009, 047 |
| TASK-049 | P4/E4.2 | [Evaluate PeerJS as an optional signaling adapter](../../board/done/TASK-049-evaluate-peerjs-optional-adapter.md) | done | 004, 010, 047 |
| TASK-050 | P4/E4.2 | [Expand browser security and identity lifecycle regressions](../../board/done/TASK-050-expand-browser-security-lifecycle-regressions.md) | done | 012, 043, 044 |
| TASK-051 | P4/E4.2 | [Document sensitive-data handling and safe error contract](../../board/done/TASK-051-document-sensitive-data-contract.md) | done | 012, 013, 043 |
| TASK-052 | P4/E4.2 | [Validate reference connectivity across devices and networks](../../board/blocked/TASK-052-validate-reference-connectivity-across-devices-and-networks.md) | blocked | 047, 048, 049, 062 |
| TASK-053 | P4/E4.2 | [Obtain independent browser security review](../../board/blocked/TASK-053-independent-browser-security-review.md) | blocked | 044, 046, 050, 051, 052 |
| TASK-054 | P4/E4.2 | [Decide package identity, license and release distribution policy](../../board/done/TASK-054-decide-package-release-identity-and-preview-policy.md) | done | 021 |
| TASK-055 | P10/E10.1 | [Evaluate pinned Unkernel on standard static hosting](../../board/blocked/TASK-055-evaluate-unkernel-static-runtime.md) | blocked | — |
| TASK-056 | P10/E10.1 | [Implement the optional Linux runtime package](../../board/backlog/TASK-056-implement-optional-linux-runtime.md) | backlog | 055 |
| TASK-057 | P10/E10.1 | [Prepare verifiable Linux runtime assets for static distribution](../../board/backlog/TASK-057-prepare-linux-runtime-assets.md) | backlog | 055 |
| TASK-058 | P10/E10.1 | [Integrate opt-in Linux guest disk persistence](../../board/backlog/TASK-058-integrate-linux-disk-persistence.md) | backlog | 056 |
| TASK-059 | P10/E10.1 | [Deliver Linux Terminal and Portable HTTP Service examples](../../board/backlog/TASK-059-deliver-linux-runtime-examples.md) | backlog | 057, 058 |
| TASK-060 | P10/E10.1 | [Validate and document the portable Linux MVP](../../board/backlog/TASK-060-validate-portable-linux-mvp.md) | backlog | 059 |
| TASK-061 | P10/E10.1 | [Validate the static FastAPI and SQLite research workload](../../board/backlog/TASK-061-validate-static-fastapi-sqlite-workload.md) | backlog | 060 |
| TASK-062 | P4/E4.2 | [Resolve authenticated provider channel ownership](../../board/done/TASK-062-resolve-provider-channel-ownership.md) | done | 047, 048, 049 |
| TASK-063 | P1 | [Adopt InfraZero.js project and library identity](../../board/done/TASK-063-adopt-infrazero-js-project-identity.md) | done | 054 |
