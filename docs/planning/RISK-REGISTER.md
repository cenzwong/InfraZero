# Risk register

Likelihood and impact are qualitative planning judgments, not measured statistics. Owners are roles and remain TBD.

| ID | Risk | Likelihood / impact | Mitigation and evidence gate | Owner role / status |
|---|---|---|---|---|
| R1 | w3dding-frame has no declared source license; source reuse is not authorized | Medium / Low after route decision | Keep the consumer independently authored; reopen only if reuse is proposed, with scoped permission and license review | Source/provenance owner / Mitigated for planned route |
| R2 | Historical PocketDB checkout was dirty, risking reliance on uncommitted code in a future migration | Medium / High if migration is scheduled | Select the actual migration revision and verify a clean isolated worktree before downstream changes; never modify donor as part of InfraZero work | Deferred until PocketDB migration is scheduled |
| R3 | Trystero/PeerJS identity binding or default signaling does not meet secure, clean-browser setup | Medium / Critical | Provider spike, two-context tests, bind auth to actual channel; fail closed/defer unsupported provider | Network/security owner / Open |
| R4 | PocketDB protocol may be too database-specific for direct generic reuse | High / Medium if migration is scheduled | Keep InfraZero generic. Evaluate PocketDB-side mapping and preserve PocketDB wire behavior in the later consumer refactor; do not add a library-specific adapter before that work is scheduled | Deferred until PocketDB migration is scheduled |
| R5 | Extraction weakens challenge, capability, expiry, replay or revocation protections | Medium / Critical | Security invariants, donor test mapping, negative tests and independent review before release | Security reviewer / Open |
| R6 | Binary transfer exceeds browser/transport memory or message limits | Medium / High | Bounded chunks, cancellation, progress, digest verification and representative asset tests | Transfer owner / Open |
| R7 | Browser lifecycle, NAT/firewall, signaling outage or storage eviction undermines availability | High / High | Explicit limitations, configurable provider facts, recovery tests and measured browser/network matrix | Browser/network owner / Open |
| R8 | Monorepo is fragmented into empty packages before APIs stabilize | Medium / Medium | Start minimal; split only for demonstrated dependency/API/lifecycle/distribution reasons | Architecture owner / Controlled |
| R9 | Node/Bare/Holepunch expands MVP and contaminates browser dependency graph | Medium / High | Separate project gates, browser import/bundle guard, no ordinary CI install | Programme owner / Controlled |
| R10 | Tests are mistaken for external deployment, physical device or cross-network proof | Medium / High | Record evidence layers separately; dedicated device/network gate in M5 | Release owner / Open |
| R11 | Upstream code license or third-party dependency terms prohibit proposed extraction/use | Medium / High | Verify file-level and transitive license terms before copy/adoption; provenance table | Legal/licensing reviewer (TBD) / Open |
| R12 | Browser support claims exceed tested versions/devices | Medium / Medium | Publish only tested matrix with exact versions and limitations | Release owner / Open |
| R13 | PocketDB TASK-080 records intermittent browser authentication failure | Unknown / Critical for any later PocketDB migration | If the downstream refactor is scheduled, establish a fresh baseline at that revision and recheck the same path in TASK-017. A mandatory failure holds PocketDB migration claims only, not InfraZero completion or release. | PocketDB migration owner if scheduled / Deferred, P2 |

## Current blockers

- TASK-031 records the accepted independent-consumer route and behavior/provenance specification. TASK-019 validates the independent consumer; no donor code or assets may be copied. Its current browser proof is same-host only.
- Candidate signaling defaults are documented by TASK-004, but no service/configuration is selected or runtime-verified; TASK-009/010 must close the security and clean-client gates for any provider they propose to support.
- PocketDB clean-install/root baseline checks and migration regressions remain open at P2; no migration compatibility claim is complete. They do not block InfraZero core or the browser MVP. Candidate dependency licenses remain to be checked before adoption.
