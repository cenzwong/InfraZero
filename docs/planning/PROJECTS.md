# Project charters

All workstreams are logical projects in one repository, not separate repositories. Role names below are proposed responsibility boundaries; named owners and staffing are TBD.

The P-number aliases below keep this programme compact and do not reuse the handoff’s `IZ-Pxx` seed IDs. Crosswalk: local P0→handoff IZ-P00; local P1→IZ-P01/IZ-P02; local P2→IZ-P03; local P3→IZ-P04; local P4→IZ-P07; local P5→IZ-P05/IZ-P06; local P6→IZ-P08; local P7→IZ-P09 and the runtime portion of IZ-P10; local P8→independent provider assessment for IZ-P10; local P9→IZ-P11. These are planning aliases only; no external projects are created.

| ID | Charter | Accountable role | Contributors / gate |
|---|---|---|---|
| P0 — Discovery and foundation | Pin and inspect sources, verify provenance/licenses, define workspace and local workflow | Programme/architecture owner (TBD) | Library engineer; security reviewer for extracted auth |
| P1 — Browser MVP | Deliver transport, protocol, identity, RPC, lifecycle and small example | Library technical lead (TBD) | Browser/network engineer; security reviewer |
| P2 — PocketDB compatibility (deferred) | Once InfraZero is complete, PocketDB may refactor to consume it while retaining database ownership and security behavior | TBD only if/when the downstream migration is scheduled; does not gate InfraZero |
| P3 — Second consumer | Validate shared contracts in photo-frame workflow and binary transfers | Application integration owner (TBD) | Browser engineer; source maintainer for upstream-only decisions |
| P4 — Browser release | Establish package usability, support matrix, security review and release readiness | Release owner (TBD) | Library maintainer, docs owner, security reviewer |
| P5 — Optional browser modules | Evaluate Yjs, persistence and compute separately against a concrete workload | Module owner per capability (TBD) | Application and browser specialists |
| P6 — Node.js headless | Specify and later implement a post-browser foreground runtime | Native-runtime owner (TBD) | Security and operations reviewer |
| P7 — Bare feasibility | Compare Bare and Node in an isolated spike. Deliver a scoped Bare runtime only after a go decision. TASK-027 is blocked on ECDSA identity compatibility after a local Node/Bare identity comparison. | Research owner (TBD) | Runtime, package and security reviewers |
| P8 — Holepunch provider assessment | Assess individual ecosystem components independently of runtime adoption. TASK-028 deferred adoption because no current workload needs these components. | Provider research owner (TBD) | Licensing/runtime reviewers |
| P9 — Cross-runtime | Add justified runtime pairing/gateway only for named application need | Architecture owner (TBD) | Security and operations reviewers |
| P10 — Portable Linux execution | Evaluate Unkernel and conditionally deliver an optional runtime and static workloads | Runtime owner (TBD) | Browser, security and licensing reviewers. Independent ML gate. |

## Ownership policy

No person has been assigned in this plan. Security-sensitive design needs a security reviewer before implementation. Release publication/deployment requires its own explicit authorization and owner. Donor repository changes remain with their upstream maintainers.
