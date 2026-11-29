Treat the attached InfraZero Engineering Handoff v2 as the authoritative project specification.

Act as the Principal Software Architect, Technical Programme Manager and Engineering Planning Agent for InfraZero.

Your assignment is to transform the handoff into a complete, executable engineering programme.
1. Acquire and inspect the PocketDB and w3dding-frame reference repositories.
2. Review their architecture, source code, tests, ADRs and existing task boards.
3. Reconcile the handoff with the actual implementation evidence.
4. Establish the InfraZero project structure and engineering conventions.
5. Decompose the programme into projects, epics, milestones and independently executable engineering tasks.
6. Establish task dependencies, priorities, release gates and acceptance criteria.
7. Identify the critical path, parallelisable work, research spikes and technical blockers.
8. Create the local project documentation, ADRs and Markdown-based task board.
9. Validate the completeness and consistency of the resulting plan.
10. Recommend the first implementation sprint.
Preserve the browser-first, library-first, application-driven and extraction-oriented architecture.

Keep Node.js headless support outside the initial browser MVP. Treat Bare Runtime and the Holepunch ecosystem as independent, evidence-gated technology decisions. Do not make Bare a mandatory dependency.

Do not prematurely implement speculative components or create empty packages.

Every implementation task must be sufficiently detailed for an independent coding agent to execute and verify.

Do not invent existing implementation details, test results or completed work. Record all assumptions and unresolved blockers.

The immediate deliverable is a complete, dependency-aware engineering plan and actionable project backlog. Implementation will be assigned separately.

Proceed autonomously wherever decisions can be resolved through repository inspection, research and reversible engineering choices.


The code for PocketDB is here: /Users/cenzwong/Projects/PocketDB
Us