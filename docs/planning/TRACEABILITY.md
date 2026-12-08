# Handoff traceability

This matrix maps the handoff’s material requirements to project scope, board tasks and planned evidence.

| Handoff section(s) | Requirement | Project | Tasks | Evidence / gate |
|---|---|---|---|---|
| 1–5 | Library mission, pinned references, candidate inventory and optional downstream consumer | P0/P2 | 002, 003, 016, 017, 030, 031 | InfraZero remains independent; PocketDB migration is deferred until InfraZero is complete and scheduled separately under ADR-006 |
| 3.1, 6, 9, 26.8–10, 38 | Post-browser Node.js, separate Bare and Holepunch research, conditional runtime pairs | P6–P9 | 026–029, 035–037 | Pinned matrices, runtime proof, independent decisions and pair-specific gates |
| 7–9 | Library-first, application-driven browser SDK with a portable core | P0/P1/P4 | 001, 006, 015, 020–022, 034 | Workspace and browser import guards, examples, two-consumer review and package evidence |
| 10 | Transport and discovery separation, direct WebRTC, adapter evidence and lifecycle | P1 | 004, 006–010, 014, 032 | Shared contract suite, provider decisions and independent-context tests |
| 11–13 | Bounded codec, identity, channel binding and RPC | P1 | 005, 009–015 | Fixtures, threat model, security negatives and authenticated Remote Calculator |
| 14–15 | Basic peer messaging, broadcast, subscriptions and discovery scope | P1 | 004, 009, 010, 015, 033 | Provider discovery, explicit RPC registration, event delivery and subscription tests. Broad service catalog remains optional. |
| 16–20 | State, storage, binary transfer, compute and AI scope | P3/P5 | 018, 023–025 | Bounded transfer proof and consumer-backed decisions for optional capabilities |
| 21–22 | Photo-frame consumer and downstream PocketDB migration | P2/P3 | 016–020, 031, 032 | Photo-frame workload validates the second consumer before M5; PocketDB wire/security compatibility is deferred until InfraZero is complete and a separate migration is scheduled |
| 23–27 | Toolchain, package distribution and release phases | All | 001, 021, 022, 032, 034 and [milestone tasks](MILESTONES.md) | Minimal workspace, early package smoke and final clean-consumer release evidence |
| 28–29 | Contract, unit, browser, migration and security regressions | P0–P4 | 005, 008, 011–022, 030, 032–034 | InfraZero gates are the browser/library tasks. TASK-030/017 are deferred downstream PocketDB baseline and migration evidence; they do not gate InfraZero completion. |
| 30–32 | Non-goals, ADRs and success criteria | All | [Task index](TASK-INDEX.md) | [Decision records](../decisions/README.md), measured example setup in TASK-015 and release matrix in TASK-022 |
| 33–34, 37 | Programme planning outputs, evidence boundaries and first sprint | All | [Task index](TASK-INDEX.md) | [Programme](PROGRAMME.md), charters, gates and filesystem board |
