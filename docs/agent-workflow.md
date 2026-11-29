# Filesystem project workflow

The repository is the durable project workspace. Markdown content and directory location hold current state; Git records history. The local board is authoritative for this programme.

## Task states

Every task is one Markdown file named `TASK-<number>-<slug>.md` with exactly these YAML front-matter keys: `id`, `title`, `priority`, `created`, `depends_on`, and `labels`.

- `board/backlog/`: defined work that is not yet eligible to start.
- `board/ready/`: scoped work eligible when dependencies are complete.
- `board/in-progress/`: actively claimed work.
- `board/blocked/`: work with a documented blocker and unblock action.
- `board/done/`: acceptance criteria are met and evidence is recorded.

No `status` field is permitted. IDs must be unique. Every dependency must resolve to exactly one live task or archived completion entry; dependencies must be acyclic. A dependency is complete only in `done/` or in an authoritative completion archive.

## Work selection and completion

1. Read `AGENTS.md`, `PROJECT.md`, this guide and the task.
2. Inspect the complete board and dependency state.
3. Claim a ready task with a non-overwriting move, then verify it is in `in-progress/`.
4. Implement only its stated scope and execute its listed checks.
5. Record exact commands, outcomes, and evidence limitations in the task.
6. Move to `done/` only when all acceptance criteria are proven; otherwise document the blocker and move to `blocked/`.

Priority order is `critical`, `high`, `medium`, `low`. Within one priority, select tasks whose dependencies are complete and whose scope fits the sprint. Do not invent schedule dates or estimates; none are baselined yet.

## Documentation and ADRs

Durable requirements belong in `docs/specs/`, architecture and migration guidance in `docs/`, research snapshots in `docs/research/`, and decisions in `docs/decisions/`. ADRs state status (`proposed`, `accepted`, `rejected`, or `superseded`), context, decision, alternatives, consequences, validation evidence and limitations. Do not describe proposed future designs as implemented.
