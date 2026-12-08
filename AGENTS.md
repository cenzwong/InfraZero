# InfraZero agent guide

## Source of truth

- `handoff.md` is the authoritative product and architecture specification.
- `PROJECT.md` and `docs/` describe the current programme and accepted decisions.
- `board/` task file location is authoritative task state. Do not add a `status` field.
- Keep reference checkouts under ignored `reference/`; never edit or commit them.
- Do not claim builds, tests, device checks, deployments, or runtime evidence unless performed and recorded.

## Before work

Read this file, `PROJECT.md`, `docs/agent-workflow.md`, the selected task, and its linked specification. Inspect `git status --short`. Start only a task in `board/ready/` whose dependencies are all in `board/done/` or the completed-task archive. Claim it with a non-overwriting move and verify the move.

## Engineering rules

- Use mise as the source of truth for local and CI Node.js/pnpm tool versions (`.mise.toml`). Run project package commands through `mise exec` or `mise run`.
- Preserve the browser-first, library-first, application-driven, extraction-oriented design.
- Keep the browser MVP independent of Node.js headless support, Bare Runtime, Pear, and Holepunch packages.
- Do not create speculative or empty packages. Start with the smallest package boundaries justified by independent dependency, API, lifecycle, or distribution needs.
- Keep application behavior in consumer applications and generic infrastructure in InfraZero.
- Record extracted source revision, path, license, modifications, and regression coverage.
- Treat security, protocol compatibility, and portability as release gates. Unknown or unverified behavior stays explicit.
- Record accepted architectural choices in ADRs. Proposed ADRs remain proposed until their validation criteria are met.

## Completion

Update the task with implementation notes and exact validation evidence. Move it to `done/` only when every acceptance criterion is supported by evidence; otherwise record the blocker and move it to `blocked/`. Run the documented board and documentation checks for planning changes. Do not run product tests or builds unless the task or user requests them.
