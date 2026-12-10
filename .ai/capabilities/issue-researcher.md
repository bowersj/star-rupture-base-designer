---
name: issue-researcher
description: Analyzes spec-pending items (and GitHub issues when issue tracking is active), queries .spec/graph.json for scoped context, drives Plan 1 + Two-Tier /spec-review, and gates transition to spec-approved.
---

# Issue Researcher Capability

## When to Use (Triggers)

- Analyzing a feature or bug during Phase 1/2 of `/spec-driven-workflow` (or an issue labeled `spec-pending` / `triage` / legacy `research pending` when GitHub issue tracking is active under `.ai/agent-rules/`).

## Instructions

1. **Fetch Open Backlog Items (When Issue Tracking Is Active):** List issues labeled `spec-pending` (also check `triage` for confirmed bugs needing `.spec/` analysis, or legacy `research pending`). *(Skip GitHub issue fetch/comment/label steps if `.ai/agent-rules/issue-work-cycle.md` is omitted.)*
2. **Load Scoped Context (Zero Bloat):**
   - Read `.spec/constitution.md`.
   - Query `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1 -QuerySpecId <id>` (PowerShell 7.4+; add `-ForPaths <paths>` if code paths are known, or `-SliceObjects` with `-ObjectNames` / `-ForPaths` when projecting specific table/object slices—guarded beyond `10` candidate objects for unfiltered queries and returning `NodeInvariants` whenever sliced `shared/*.md` files are omitted from `ContextFiles`) to load only applicable `.spec/standards/`, `depends_on` contracts, and `SharedCodePathSiblings`. Only add `-IncludeStateNeighbors` if shared state contracts are being altered. (`-QuerySpecId standards/<id>` also populates `applies_to` reverse dependents in `DependedOnBy`.)
   - Search relevant codebase paths to verify existing contracts and test coverage.
3. **Record Research Notes (When Issue Tracking Is Active):** Append a structured "Research Note" comment to the issue citing verified file paths, symbol names, `.spec/` contract gaps, and—for database or query changes—a mandatory **`Performance Impact`** assessment (locking, indexing, row estimates, and shard/tenant isolation). *(When issue tracking is omitted, include these notes in Plan 1 / Plan 2.)*
4. **Execute Plan 1 & Phase 2 Review:**
   - Draft proposed `.spec/` and `.spec/graph.json` updates (if contracts change) as an `implementation_plan.md` artifact (`RequestFeedback: true`) and obtain user approval before editing `.spec/` (and before creating the working branch if not already created). Keep the issue labeled `spec-pending` during Plan 1 edits.
   - Run `/spec-review` (Tier 1 validator + Tier 2 semantic review) until both pass.
   - *(If zero `.spec/` changes are needed, record Combined-Gate eligibility in the Research Note/plan so `issue-coder` can proceed to Phase 3a.)*
5. **Handoff Gate (When Issue Tracking Is Active):** Once Phase 2 `/spec-review` passes (or Combined-Gate eligibility is confirmed), transition the issue label from `spec-pending` (or `triage` / legacy `research pending`) to **`spec-approved`** (do **not** apply `implementation needed`—`issue-coder` owns Phase 3a Plan 2 authoring and transitions `spec-approved` -> `implementation needed` only after Plan 2 is approved).
