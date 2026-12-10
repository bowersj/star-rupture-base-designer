# Repository AI Entry Point

This repository uses `AGENTS.md` as the authoritative AI entry point.

## Mandatory Plan Approval Gate (Hard Freeze)

- Before modifying `.spec/`, source files, tests, or configuration files (or running state-mutating commands), you **MUST** follow `.ai/workflows/spec-driven-workflow.md`:
  1. When GitHub issue tracking is active (opt-in—enabled when `.ai/agent-rules/issue-work-cycle.md` or a repo-customized work-cycle rule is present under `.ai/agent-rules/`), ensure an active GitHub Issue ID exists (Phase 0, read-only triage/capture—do NOT mutate source files or create branches before plan approval).
  2. Create an `implementation_plan.md` artifact with `RequestFeedback: true`.
  3. **STOP calling tools immediately** after creating/updating the plan artifact and wait for explicit human approval (via chat confirmation or the "Proceed" action).
- *(Plan 1 approval authorizes `.spec/` and branch setup while keeping implementation frozen until Plan 2 approval. Plan 1 and Plan 2 may combine into a single gate **only** when zero `.spec/` files or `.schema.json` contracts change, with an explicit Combined-Gate notice. Read-only/advisory `.ai/reports/` audit writes via `gh-pm` and offline staging replays via `repo-sync` are exempt from Plan 1/2 code gating.)*

## Start Here

1. Review `.spec/constitution.md` to understand repository purpose, hierarchy, and authority boundaries.
2. Query `.spec/graph.json` via `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1` (`-QuerySpecId` / `-ForPaths`, requiring PowerShell 7.4+) to load only scoped `.spec/standards/`, contracts, and state neighbors.
3. Check `.ai/agent-rules/` (when present, e.g., `.ai/agent-rules/issue-work-cycle.md` or repo-customized work-cycle rules—its presence activates mandatory GitHub issue tracking and offline `.ai/staging/` gates) and review `.ai/` for agent-oriented execution workflows and reusable capabilities.
4. Follow human instructions first when they conflict with repository conventions.

## Navigation Rules

- Treat `.spec/` as the source of truth for repository intent and implementation contracts.
- Treat `.ai/` as execution support for agents and contributors.
- Keep vendor-specific files thin and route them back to this file.
- Begin specification discovery with `.spec/constitution.md`.
- Preserve repository-owned distinctions between capabilities, workflows, and personas.
- Add project-specific specifications before adding platform-specific discovery wrappers.
