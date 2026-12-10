# ADR-008: Package release versioning and rollback

- Status: proposed
- Date: 2026-11-28
- Decision owner: InfraZero maintainers

## Context

The handoff requires ESM and declarations, explicit exports, semantic versioning, a changelog, package documentation, clean-consumer checks and no publication without authorization. The release owner initially approved `@cenzwong/infrazero@0.1.0` on npm under MIT on 2026-11-29. The 2026-12-08 InfraZero.js identity handoff supersedes that package name with `infrazero`; `npm view` returned E404 for `infrazero`, `infrazero.js`, and `@infrazero/core` on 2026-12-08 and again on 2026-12-10. The package remains private pending separate release authorization. Local tarballs are test artifacts.

## Proposed decision

- Use `infrazero` as the single npm package name, subject to a fresh availability check before any release. Do not reserve or publish it through this decision. Use MIT for permissive reuse of first-party code.
- Start authorized public releases at `0.1.0` and apply SemVer and a changelog. Keep the manifest private through release assurance.
- For every authorized candidate, record the source revision, lockfile, mise tool versions, changelog, packed manifest, tarball SHA-256 and browser/runtime matrix. Keep candidate artifacts immutable; corrections use a new version and new verification evidence.
- For an authorized static deployment, retain the prior known-good artifact and deployment revision. Restore that exact artifact/revision to roll back, then rerun the advertised static smoke flow.
- Do not publish, deploy, reserve a package name or create external repositories through this decision.

The npm-specific deprecation/withdrawal procedure and rollback rehearsal still require evidence before this ADR can be accepted.

## Alternatives considered

- Publish `0.1.0` now: rejected because the package name, license, security/provider gates and support claim are unresolved.
- Mutate or replace an existing version to correct a candidate: rejected because consumers need an immutable artifact and reproducible digest.
- Treat a static deployment rollback as proof of package-registry rollback: rejected because the distribution mechanisms have different operational controls.

## Consequences

`CHANGELOG.md` can track local development without implying a release. The local release checklist must remain no-go while security, signaling and browser support gates are open. No external package or deployment is created by this proposal.

The release owner declined a restricted experimental developer preview. The general browser release continues through M5.

## Validation criteria for acceptance

- Package namespace, license, registry/distribution target and public version policy are approved by maintainers.
- Changelog and immutable artifact/digest recording are part of the release procedure.
- The selected static deployment has a rehearsed restore path; any package registry has a separately reviewed deprecation/withdrawal procedure.
- Clean-consumer and security/browser gates pass for the exact candidate revision before authorization to publish/deploy.

## Reversibility

This policy remains proposed and can be amended before the first public release. Private local tarballs and their recorded digests do not constitute a public release.
