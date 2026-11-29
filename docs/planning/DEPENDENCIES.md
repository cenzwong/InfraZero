# Task dependencies

The task front matter defines the mandatory prerequisites. Arrows flow from prerequisite to dependent task. Decision gates for conditional work are described below.

```mermaid
flowchart TD
  T001["TASK-001 Workspace"]
  T002["TASK-002 Pinned photo-frame source"]
  T003["TASK-003 PocketDB provenance"]
  T004["TASK-004 Provider spike"]
  T005["TASK-005 Threat model"]
  T006["TASK-006 Transport contract"]
  T007["TASK-007 Direct WebRTC"]
  T008["TASK-008 Contract suite"]
  T009["TASK-009 Trystero deferred"]
  T010["TASK-010 PeerJS deferred"]
  T011["TASK-011 Codec"]
  T012["TASK-012 Identity and pairing"]
  T013["TASK-013 RPC"]
  T014["TASK-014 Lifecycle"]
  T015["TASK-015 Remote Calculator"]
  T016["TASK-016 PocketDB adapter"]
  T017["TASK-017 PocketDB regression gate"]
  T018["TASK-018 Binary transfer"]
  T019["TASK-019 Photo-frame validation"]
  T020["TASK-020 Consumer API review"]
  T021["TASK-021 Final package consumer"]
  T022["TASK-022 Browser release candidate"]
  T023["TASK-023 Yjs evaluation"]
  T024["TASK-024 Persistence evaluation"]
  T025["TASK-025 Compute evaluation"]
  T026["TASK-026 Node transport decision"]
  T027["TASK-027 Bare decision spike"]
  T028["TASK-028 Holepunch assessment"]
  T029["TASK-029 Cross-runtime decision"]
  T030["TASK-030 PocketDB baseline"]
  T031["TASK-031 Photo-frame route decision"]
  T032["TASK-032 Hello Peer (done)"]
  T033["TASK-033 Peer messaging"]
  T034["TASK-034 Early package smoke"]
  T035["TASK-035 Foreground Node peer"]
  T036["TASK-036 Browser to Node proof"]
  T037["TASK-037 Conditional Bare workload"]
  T038["TASK-038 WebRTC channel binding research"]
  T039["TASK-039 Photo-frame commands"]
  T040["TASK-040 Revisioned playlist"]
  T041["TASK-041 Bounded photo assets"]
  T042["TASK-042 Photo-frame recovery"]
  T043["TASK-043 Safari binding fix"]
  T044["TASK-044 RPC authorization and cancellation"]
  T045["TASK-045 Resource budget contract"]
  T046["TASK-046 Runtime-local budgets"]
  T047["TASK-047 Provider-neutral interfaces"]
  T048["TASK-048 Trystero assessment"]
  T049["TASK-049 PeerJS assessment"]
  T050["TASK-050 Security lifecycle regressions"]
  T051["TASK-051 Sensitive-data safeguards"]
  T052["TASK-052 Cross-device/network proof"]
  T053["TASK-053 Independent security review"]
  T054["TASK-054 Release owner decisions"]
  T062["TASK-062 Authenticated provider channel ownership"]
  T001 --> T006
  T006 --> T007
  T006 --> T008
  T007 --> T008
  T005 --> T038
  T007 --> T038
  T004 --> T009
  T008 --> T009
  T014 --> T009
  T004 --> T010
  T008 --> T010
  T014 --> T010
  T001 --> T011
  T005 --> T011
  T005 --> T012
  T007 --> T012
  T011 --> T012
  T038 --> T012
  T008 --> T013
  T011 --> T013
  T012 --> T013
  T013 --> T014
  T009 --> T015
  T010 --> T015
  T032 --> T015
  T033 --> T015
  T015 --> T016
  T016 --> T017
  T030 --> T017
  T005 --> T018
  T011 --> T018
  T032 --> T018
  T002 --> T019
  T015 --> T039
  T039 --> T040
  T018 --> T041
  T040 --> T041
  T039 --> T042
  T040 --> T042
  T041 --> T042
  T031 --> T019
  T039 --> T019
  T040 --> T019
  T041 --> T019
  T042 --> T019
  T019 --> T020
  T020 --> T021
  T034 --> T021
  T019 --> T022
  T021 --> T022
  T022 --> T016
  T020 --> T023
  T020 --> T024
  T020 --> T025
  T022 --> T026
  T036 --> T029
  T003 --> T030
  T008 --> T032
  T014 --> T033
  T006 --> T034
  T026 --> T035
  T035 --> T036
  T011 --> T027
  T012 --> T027
  T013 --> T027
  T020 --> T027
  T020 --> T028
  T027 --> T037
  T036 --> T037
  T013 --> T044
  T013 --> T045
  T018 --> T045
  T020 --> T045
  T044 --> T046
  T045 --> T046
  T006 --> T047
  T007 --> T047
  T008 --> T047
  T020 --> T047
  T004 --> T048
  T009 --> T048
  T047 --> T048
  T004 --> T049
  T010 --> T049
  T047 --> T049
  T012 --> T050
  T043 --> T050
  T044 --> T050
  T012 --> T051
  T013 --> T051
  T043 --> T051
  T047 --> T052
  T048 --> T052
  T049 --> T052
  T047 --> T062
  T048 --> T062
  T049 --> T062
  T062 --> T052
  T044 --> T053
  T046 --> T053
  T050 --> T053
  T051 --> T053
  T052 --> T053
  T021 --> T054
  T046 --> T022
  T047 --> T022
  T050 --> T022
  T051 --> T022
  T052 --> T022
  T053 --> T022
  T054 --> T022
```

## Scheduling and decision gates

- [Programme](PROGRAMME.md) explains the browser release paths, parallel work and first sprint. [Milestones](MILESTONES.md) defines the evidence required for each gate.
- TASK-031 records the accepted independent photo-frame behavior specification and provenance rules. TASK-039–042 and integrated TASK-019 are complete; M4 has passed its local consumer gate. TASK-020 reviewed the two InfraZero workloads. PocketDB source audit TASK-003 is provenance history only and is not a prerequisite for core InfraZero work.
- TASK-009/010 are complete as evidence-backed deferrals; they add no provider dependency and do not block the direct-WebRTC M1 proof. TASK-018 and TASK-033 are complete. TASK-019–020 are complete; TASK-021 owns final packed-consumer verification and does not wait on PocketDB. TASK-016/017/030 are low-priority downstream migration work and are outside the active InfraZero completion path.
- TASK-037 requires a Bare go decision for the selected workload, in addition to the completed prerequisites shown above. Require TASK-028 only when the approved workload adopts a Holepunch component.
- TASK-029 starts after the verified Node baseline. A pair using Bare requires TASK-037 evidence. A pair using a Holepunch component requires the applicable TASK-028 decision. Add the selected prerequisites to the follow-on delivery tickets before promotion.
- TASK-027 waits for the generic codec, identity/authentication, RPC security fixtures and two-consumer review so its POC and Node comparison use implemented semantics and a demonstrated workload. TASK-028 independently waits for the two-consumer review to identify a concrete workload. Neither task blocks the browser release, and neither depends on the other.
- TASK-044 and TASK-051 use completed RPC/security foundations. TASK-045 completed the local budget contract and TASK-046 implementation is complete. TASK-047 builds on the completed transport/provider base; optional provider assessments TASK-048/049 depend on it. TASK-050 completed Safari and Chrome Stable lifecycle harnesses with local budgets enabled. Physical network validation TASK-052 depends on the connectivity interfaces and both optional provider assessments; it remains externally constrained by device/network configuration. Independent review TASK-053 depends on the implemented remediation/evidence set and must be performed by a reviewer outside the implementation. Package/preview policy TASK-054 records release-owner decisions. All feed the still-open TASK-022 M5 gate.

## Optional portable Linux runtime

TASK-055 → TASK-056 and TASK-057. TASK-056 → TASK-058. TASK-057 and TASK-058 → TASK-059 → TASK-060. TASK-056/057 require a proceed outcome from TASK-055. This chain has no dependency edge to M5.

TASK-061 follows TASK-060 to test the [IZ-HYP-001 full-stack workload](../research/IZ-HYP-001-static-linux.md). Its results do not gate ML or M5.
