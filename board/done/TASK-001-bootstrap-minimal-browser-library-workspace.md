---
id: TASK-001
title: Bootstrap the minimal browser library workspace
priority: critical
created: 2026-11-27
depends_on: []
labels: [P0, E0.1, foundation]
---

# Goal

Create a reproducible TypeScript/pnpm development workspace that can host the browser MVP without empty or speculative packages.

# Context

See handoff sections 23–24 and [programme](../../docs/planning/PROGRAMME.md). PocketDB is a pnpm TypeScript workspace; InfraZero has no package implementation yet. Choose pinned tool versions from available stable tooling and record rationale.

# Scope

- Add root package/workspace metadata, lockfile, TypeScript and test/lint/format configuration, and portable scripts for check, typecheck, unit tests and build.
- Create the root browser package with a real transport contract and deterministic paired in-process adapter as its first usable API. TASK-006 refines this first-party foundation against handoff §10.1 and records provenance; PocketDB remains a future consumer.
- Do not scaffold the long-term package list.
- Add a CI workflow for deterministic static/unit checks without installing Bare or requiring external signaling.
- Document local setup for the pinned Node.js and pnpm toolchain.

# Acceptance Criteria

- [x] A clean checkout can install from the lockfile and run documented checks.
- [x] The first package has an explicit browser-safe public entry point and no runtime dependency on PocketDB, Node-only modules, Bare, Pear or Holepunch.
- [x] CI checks run without external peer/signaling services.
- [x] Tool versions, commands and package boundary rationale are recorded in project documentation.

# Implementation Notes

Created the private root ESM package with explicit JavaScript and declaration exports. Its initial API is a provider-neutral byte transport contract and deterministic in-process pair. The pair copies sent bytes, enforces an explicit byte maximum, delivers synchronously in order, reports close on both peers, and supports listener cleanup. No provider, database, native runtime or external production dependency is included.

At TASK-001 completion, pinned Node.js 26.13.1, pnpm 12.23.0, TypeScript 6.0.3, Vitest 4.0.16 and Biome 2.6.7. pnpm explicitly approves only esbuild's install script because Vitest's Vite dependency requires its platform binary. Initial GitHub Actions and README used the same direct Node/pnpm pins. TASK-006 later replaces direct tool selection with `.mise.toml` and `jdx/mise-action` per the project owner's updated toolchain decision.

The original acceptance criterion required setup without Mise and was met when TASK-001 closed. On 2026-11-28 the project owner changed the toolchain convention: Mise is now the source of truth for local and CI Node/pnpm selection. TASK-006 implements that follow-up; the original completion evidence above remains historical.

# Validation

`pnpm install --lockfile-only` and `pnpm install --frozen-lockfile` passed. `pnpm check` passed formatting, lint, typecheck, 5 Vitest tests and the TypeScript build on Node 26.13.1 / pnpm 12.23.0. `ruby -e 'require "yaml"; YAML.load_file(".github/workflows/ci.yml")'` parsed the workflow. `pnpm list --prod --depth Infinity` reported no production dependencies. Source and dist scans found no Node built-in imports. `pnpm pack` produced `infrazero-0.1.0.tgz` with SHA-256 `a8af8fd4103810e8935e2e8e3593b30956be5055c425b74b7922ac2a0f2324f3`; an offline temporary npm consumer installed it and imported the public API successfully, then exchanged a message and closed both peers. This does not prove a real browser or network transport. The first npm consumer attempt hit the machine's root-owned npm cache, then passed with a cache under the temporary consumer directory. `git diff --check` and the board/link validator pass.
