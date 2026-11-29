---
id: TASK-031
title: Decide the photo-frame consumer source route
priority: high
created: 2026-11-27
depends_on: []
labels: [P0, E0.1, licensing, provenance]
---

# Goal

Record one route for the second consumer: a migration with permission to adapt w3dding-frame, or an independently authored application based on a reviewed behavior specification.

# Context

The clean pinned checkout at `reference/w3dding-frame` has no `LICENSE`/`COPYING` file and no package `license` field. The user has identified themself as the repository author (the repository is under `cenzwong`); authorship identifies the decision-maker but no license or explicit project-specific reuse terms have yet been recorded. See [reference evidence](../../docs/research/REFERENCES.md).

# Scope

- For source migration, record the author's permission and its scope for adaptation, local validation and any intended distribution.
- If scoped permission is unavailable, prepare a behavior-only specification covering admin/display roles, playlist updates, URL and file inputs, reconnection and transfer limits. Record project-owner acceptance that the independent consumer satisfies the handoff’s second workload.
- Review dependency licenses separately before redistributing or copying third-party code.
- Do not modify the upstream repository, copy source into InfraZero, or treat public availability as a license.

# Acceptance Criteria

- [x] A linked route decision names the selected option and the evidence supporting it: [photo-frame workload specification](../../docs/specs/photo-frame-workload.md).
- [x] The independent implementation route has an accepted behavior specification and explicit code/asset provenance rules. No donor source or assets are authorized for reuse.

# Implementation Notes

- Selected route: independently authored photo-frame consumer based on a behavior-only specification. The handoff requires validating this application workload; it does not require migrating the reference app's code.
- This route avoids copying source or assets from a repository with no declared license. The user's instruction to resolve reversible engineering choices autonomously authorizes recording this planning route; it does not grant or imply any source-reuse license.
- The contract distinguishes behavior observed at the pinned donor revision from additional behavior required by handoff §22.4 and labels unmeasured application limits as assumptions.
- TASK-019 owns implementation, consumer-specific provenance, and runtime proof.

# Validation

Reviewed the route, behavior contract, source revision/path, and independent-code/asset provenance requirements against `handoff.md` §22.4 and the pinned `reference/w3dding-frame/src/App.tsx`. The reference checkout remains unchanged. No source-reuse license was inferred. The spec's four initial resource limits are explicitly identified as design assumptions, not measurements. Planning-only validation: local Markdown links and board invariants pass; `git diff --check` passes. No application, browser, or runtime checks were run because this ticket creates a specification only.

# Blocker

No remaining blocker for selecting the independent-consumer route. Source migration remains disallowed unless a future route decision records scoped permission and license review. TASK-019 still depends on the independent SDK, bounded transfer, and authenticated lifecycle prerequisites listed in its front matter.
