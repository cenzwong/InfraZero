# InfraZero engineering programme

**Specification:** [Engineering Handoff v2](../../handoff.md), authoritative.
**Planning snapshot:** 2026-11-27.
**Programme state (2026-11-29):** The minimal root library, in-process transport, direct WebRTC adapter, draft generic protocol-v1 codec, browser identity/pairing, registered bounded RPC, lifecycle/recovery, best-effort events, bounded binary transfer, local two-context Hello Peer, and authenticated Remote Calculator are implemented. TASK-043 resolved the packed Safari pairing defect using live certificate/active-SDP binding and passed the same packed consumer flow in Safari 27.0.1 and Chrome Canary 160.0.8189.0 (RPC `42`, subscribed event). These exact-build same-host/manual-SDP runs are not stable-channel range or cross-network evidence. Owner security steering accepts provider-agnostic interfaces, mandatory channel binding, an RPC authorization/cancellation contract, lightweight local budgets and sensitive-data responsibilities. TASK-044 and TASK-051 are complete with deterministic RPC and sensitive-data regression evidence. TASK-050's local lifecycle harness passed in Safari 27.0.1 and Chrome Stable 158.0.8127.89 with runtime-local budgets enabled. TASK-045 completed the budget contract and TASK-046 completed the shared context; a dedicated authenticated budgeted transfer passes locally in Chrome 156; the earlier timeout was reproduced with RPC and transfer sharing a connection. Workload tuning and release assurance remain open. TASK-047 completed connectivity interfaces; TASK-048 deferred Trystero after a channel ownership incompatibility; TASK-049 deferred PeerJS over added-channel ownership; TASK-062 corrected the initial serialized pairing test and completed a locally tested separate-connection signaling candidate. Optional provider assessments, cross-device/network proof, and independent review remain open. TASK-054 records the owner-approved npm package and no-preview decision. M5 remains open; no preview has been approved and no publication/deployment is authorized. PocketDB is downstream and does not gate InfraZero.

Navigation: [projects](PROJECTS.md) · [milestones](MILESTONES.md) · [release scope](RELEASE-SCOPE.md) · [dependencies](DEPENDENCIES.md) · [risks](RISK-REGISTER.md) · [task index](TASK-INDEX.md) · [handoff traceability](TRACEABILITY.md).

## Objective and planning choices

Deliver a reusable TypeScript infrastructure library that lets browser applications provide and consume peer services without a user-managed backend. Deliver the browser transport and secure SDK slices, validate the Remote Calculator and independent photo-frame workloads, and prepare the browser release candidate. PocketDB is a downstream consumer that may refactor against the completed InfraZero project after its release gates close and the work is scheduled (ADR-006). Optional browser modules have separate gates. Node.js headless follows browser release validation. Bare and Holepunch decisions use independent evidence.

The smallest reliable first implementation is one vertical slice and a minimal workspace, not the whole proposed monorepo. Start with internal module boundaries and create a publishable package only when its API/dependency/lifecycle warrants it. This directly follows the handoff’s no-empty-package rule and keeps the first consumer feedback early.

## Projects and epics

| Project | Epic | Outcome | Gate |
|---|---|---|---|
| P0 — Programme Foundation | E0.1 Workspace and provenance | Reproducible workspace conventions, source/license inventory and first-party provenance records | Core workspace and extraction boundaries documented; no unreviewed code copied. Donor migration baselines are later consumer gates. |
| P1 — Browser MVP | E1.1 Transport; E1.2 Protocol and identity; E1.3 RPC, lifecycle and messaging; E1.4 authenticated example | Two browser peers communicate securely through a generic library API | Hello Peer proves direct WebRTC. The calculator exercises secure RPC and events on every supported browser adapter. Deterministic tests use the in-process adapter. |
| P2 — PocketDB Consumer (deferred until InfraZero is released and migration is scheduled) | E2.1 Consumer refactor; E2.2 regression migration | PocketDB can later refactor to consume the released InfraZero library while retaining application-owned database behavior | Explicit follow-on only; no PocketDB baseline, source, test, adapter or migration task gates InfraZero completion or release (ADR-006). |
| P3 — Second Consumer | E3.1 w3dding-frame integration; E3.2 binary transfer | A non-database application proves shared abstractions, bounded commands and binary transfer | Consumer behavior works through InfraZero with app-owned regression coverage |
| P4 — Browser Release | E4.1 packaging; E4.2 security/connectivity/release assurance | Clean external browser consumer can install and use packed release artifacts with bounded claims | TASK-044–051 security/provider remediation, TASK-052 cross-device/network proof, TASK-053 independent review, TASK-054 package-owner decision, then TASK-022 M5 gate; publication separately authorized |
| P5 — Optional Browser Capabilities | E5.1 state; E5.2 persistence; E5.3 compute/AI research | Optional modules justified by demonstrated consumers | Each module has a consumer, contract, support and failure model; not a browser MVP gate |
| P6 — Node.js Headless | E6.1 runtime and operations | Explicit post-browser headless node and browser-to-Node proof | Browser release gates passed; transport/security/lifecycle/persistence/restart proof complete |
| P7 — Bare Feasibility | E7.1 Bare research and conditional adoption | Runnable POC and evidence-backed Bare decision. Deliver an approved workload only after go. | Independent comparison with Node.js and a separate M8 native acceptance gate |
| P8 — Holepunch Providers | E8.1 independent ecosystem assessment | Evaluate individual networking/storage components and their fit | Separate licenses, APIs, runtime support and real workload evidence; Bare not presumed |
| P9 — Cross-runtime | E9.1 conditional interoperability | Add only a proven runtime/transport pair or gateway required by an app | Real workload, reviewed trust model, bounded scope and repeatable end-to-end proof |
| P10 — Portable Linux execution | E10.1 optional runtime feasibility and MVP | Explicit local Linux execution and two static examples | Independent ML gate, starting with TASK-055. See the [runtime specification](../specs/portable-linux-runtime.md). |

## Milestones and release gates

[Milestones and exit criteria](MILESTONES.md) defines the gates and their required board evidence. Hello Peer is the M1 direct WebRTC demo, and the authenticated Remote Calculator is the M2 SDK proof. The photo-frame workload closes M4 before the browser release candidate at M5. PocketDB's WIP refactor is a separate post-M5 consumer stream under ADR-006.

## Browser release dependency paths

- **Transport:** TASK-006 established the handoff-based contract and in-process adapter; TASK-007 supplies the first-party browser WebRTC provider; TASK-008 exercises the same contract against both. TASK-032 proves a local same-host Hello Peer path in Chrome Canary 159 with manually exchanged SDP and no ICE servers; it is not a cross-network or provider support claim. TASK-038 supplied the live-channel binding evidence that unblocked TASK-012. TASK-021 verified final package installation/exports, and TASK-022 verified the final artifact's local calculator flow in Chrome Canary 160.
- **Secure SDK:** TASK-012 joins the codec and WebRTC paths with live-channel binding while the raw transport peer label remains untrusted metadata. TASK-013/014 provide authenticated RPC and lifecycle; TASK-033 events and TASK-018 transfer are complete. TASK-044 verifies the dispatch/cancellation contract; TASK-046 adds shared local budgets after TASK-045's design; TASK-050/051 expand lifecycle and sensitive-data evidence. Optional provider assessments remain in TASK-048/049; no provider is mandatory.
- **Consumers and release:** TASK-015, TASK-018 and pinned behavior evidence TASK-002/TASK-031 enabled the independent photo-frame stream; TASK-039–042 and TASK-019 completed M4. TASK-021 verified the final package. New M5 remediation tasks feed TASK-022: provider interfaces and assessments (TASK-047–049), physical network proof (TASK-052), security regressions (TASK-044–046, TASK-050/051), independent review (TASK-053) and package-owner decision (TASK-054). TASK-016/017/030 remain downstream PocketDB work and do not gate InfraZero.

The [task dependency graph](DEPENDENCIES.md) shows the exact prerequisites, including joins. No duration estimates are baselined, so the release dependency paths are the planning view of the critical path.

TASK-004 evaluates Trystero and PeerJS. TASK-009 and TASK-010 require passing proof for any provider included in the SDK, or an evidence-backed decision that explicitly defers it. A deferred adapter remains unsupported and the direct WebRTC acceptance path remains mandatory.

## Parallelisable work

- Foundation tasks are complete. TASK-021 and M4 tasks are done. TASK-022 is blocked at M5; PocketDB tasks are deferred and are not included in InfraZero release work.
- TASK-019 and TASK-020 completed the second-consumer and abstraction gates. TASK-021 completed the final package smoke. Independent release/security decisions are the current blockers.
- The photo-frame source route and behavior contract are recorded. Its independent implementation depends on TASK-015/TASK-018 and makes no source reuse claim. PocketDB remains outside this workstream.
- Optional state, persistence and compute investigations can proceed independently after the two-consumer review. Bare and Holepunch research are independent of each other and of browser release gates.

## Research spikes and blockers

| Item | Status | Unblock / decision evidence |
|---|---|---|
| w3dding-frame source reuse | No repository license or source-reuse grant is recorded; TASK-031 selects an independently authored consumer | [Photo-frame workload specification](../specs/photo-frame-workload.md) records observed source behavior, handoff-required behavior, initial application bounds, and provenance rules. |
| PocketDB WIP baseline | Targeted tests passed in a temporary pinned-source snapshot. The clean-install attempt at commit `393349a8301f32fecdd14b63b7896cfb24b59d57` could not provision pinned pnpm 11.25.0; root and client suites were not run, and TASK-080 stopped before browser launch because Vite was unavailable. This is historical reference evidence only and outside InfraZero's active critical path. | If a PocketDB consumer refactor is scheduled after InfraZero is complete, select the actual migration revision and capture a fresh baseline then; do not use the current WIP baseline as a release gate. |
| Trystero/PeerJS support and signaling defaults | Trystero 0.27.0 deferred after a local added-channel disconnect; PeerJS was deferred over shared-channel ownership; a separate-connection signaling candidate passed locally | TASK-047 defines provider-neutral seams; TASK-048 recorded a Trystero deferral and TASK-049 recorded a PeerJS deferral. No provider/service becomes mandatory. |
| Generic protocol mapping | Draft v1 envelope and codec implemented by TASK-011; external protocol acceptance remains open | For a future PocketDB consumer refactor, use the documented opaque-frame boundary where needed and keep PocketDB's envelope/application policy on the consumer side. TASK-016/017 are deferred and do not affect M5. |
| Identity across adapters | Open security question | Demonstrate binding of authenticated identity to the actual connected peer/channel for each adapter; otherwise fail closed or defer provider. |
| Public signaling availability/reliability | No application-usable signaling/ICE configuration has passed; manual SDP is a debugging reference | TASK-047–052 define interfaces, assess optional providers and require cross-device/network plus direct-failure/relay evidence before general connectivity claims. No centralized service is mandatory. |
| Reference licenses | PocketDB Apache-2.0 source inventory is complete; w3dding-frame has no declared license, and its source is excluded from reuse | Candidate provider licenses are documented in `docs/COMPATIBILITY.md`; review full transitive dependency licenses before adoption. Independently authored photo-frame code/assets need their own provenance records. |
| Bare, Node and Holepunch compatibility | Unverified future work | Keep separate evidence spikes/ADRs; never infer current support from ecosystem documentation or package names. |
| Independent security review and mandatory finding closure | Blocker; no independent reviewer assigned | TASK-053 records the external dependency. Implement and test remediations first; reviewer inspects the exact revision and records each finding disposition. |
| Safari packed consumer | TASK-043 diagnosis/fix complete; final local packed smoke passes | Include Safari only in a reviewed, bounded support claim after independent security and version-range evidence; the one passing 27.0.1 run is not a support promise. |
| Package identity, license and distribution target | Approved by the release owner in TASK-054 | Complete npm release assurance and the rollback procedure before accepting ADR-008. |
| Physical device and cross-network coverage | Not tested | Keep these limitations out of support claims; require this evidence only for a release promise that includes those topologies. |

## Assumptions and unresolved decisions

- TypeScript and pnpm are the engineering baseline specified by the handoff. mise in `.mise.toml` is the single source for local and CI Node `26.13.1` / pnpm `12.23.0` selection; package metadata pins TypeScript `6.0.3`, Vitest `4.0.16` and Biome `2.6.7`. These toolchain pins are not product runtime support claims.
- The MVP may support one viable discovery adapter if the second fails its gates; the handoff’s preferred Trystero/PeerJS scope must be reconciled with measured evidence before freezing support promises.
- The local w3dding-frame build passed, the lint command failed for missing configuration, and the donor has no test script. TASK-031 selected an independently authored consumer; TASK-019 passed that route using the accepted behavior specification. Donor status remains reference research, not InfraZero evidence.
- The first runnable consumer should be a tiny example, not a large console. A console is not an MVP requirement.
- No estimates, delivery dates, staffing assumptions, public package names, release version, signaling vendor, or support matrix are baselined.

## Recommended first release-completion sprint

The foundation and browser workload implementation are complete; prioritize the security/connectivity remediation wave while preserving external assurance gates. Do not assign dates or estimates until capacity is known. PocketDB has no work in this sprint.

1. **Implement core remediations:** TASK-050 stable-browser lifecycle evidence is complete; TASK-046 bounded local budgets and TASK-051 sensitive-data tests are complete. TASK-045 budget API design is complete. TASK-044 authorization/cancellation regressions are complete.
2. **Establish connectivity evidence:** review the locally tested TASK-062 provider candidate after the TASK-048/049 deferrals, then run TASK-052 on physical devices/networks with a direct-failure/relay case.
3. **Close assurance/owner gates:** complete TASK-053 with an independent reviewer and reassess TASK-022. TASK-054 records the package and preview policy. M5 remains open until applicable general-release criteria are evidenced; preview cannot bypass it.

TASK-028 completed a separate defer assessment: no present consumer requires a Holepunch component. TASK-027 is blocked after the pinned Bare crypto provider rejected the required ECDSA identity; a Node identity comparison passed, but authenticated RPC and benchmarks remain unverified. TASK-026 Node.js headless remains gated by M5. None of these tracks is a prerequisite for the browser MVP. Optional browser modules stay outside the release critical path unless consumer evidence justifies them.

## Definition of ready and done

Ready requires a single bounded outcome, source/spec references, explicit dependencies, acceptance checks and known risks. Done requires all checkboxes supported by recorded validation evidence, relevant docs updated, and no claim beyond the evidence layer actually achieved. See [workflow](../agent-workflow.md) and [board](../../board/README.md).
