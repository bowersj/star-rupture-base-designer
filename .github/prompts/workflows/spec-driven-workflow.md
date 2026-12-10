---
description: Use when starting any feature, bug fix, idea capture, or architectural change to run Phase 0 (Issue Triage & Deduplication), Phase 1 (Plan 1 .spec/ updates), Phase 2 (Two-Tier /spec-review), and Phase 3 (Plan 2 RequestFeedback approval gate, unit/schema tests, Two-Pass Alignment Review, and Docs/ sync). Supports a Combined Gate notice only when zero .spec/ files change. Do not use for standalone spec consistency audits (use spec-review) or code-vs-spec drift audits (use spec-alignment-review).
---

# Spec-Driven Workflow

All feature work, bug fixes, idea captures, and architectural changes MUST follow this 3-phase workflow (plus Phase 0 triage) to prevent duplicate issues, architectural drift, and unverified code changes.

## When to Use & Boundaries

- **Triggers:** New feature requests, enhancements, bug fixes affecting specified behavior or `.schema.json` contracts, or architectural changes in `.spec/architecture/`.
- **Issue Tracking Gate (Opt-In):** GitHub issue creation, commenting, and label gates apply **when issue tracking is active** (`.ai/agent-rules/issue-work-cycle.md` or a repo-customized work-cycle rule exists in `.ai/agent-rules/`). When omitted, skip GitHub issue mutations and run Phase 0 as local read-only context discovery.
- **MUST** (when issue tracking is active) check existing issues for duplicates before creating a new GitHub Issue in Phase 0, and **MUST NOT** modify `.spec/` or source code without an active Issue ID.
- **MUST NOT** modify source, test, or configuration files before an implementation plan (`RequestFeedback: true`) is explicitly approved by the user.
- **MUST NOT** skip Phase 2 (`/spec-review`) when `.spec/` files or `.schema.json` contracts are created or modified.
- **MUST NOT** patch around a `Spec Gap` test failure in code; halt code edits, isolate provisional changes cleanly, and update `.spec/` first.
- **MUST** sync `Docs/` via `/update-docs` before marking implementation complete.

---

## Phase 0: Change-Spec Triage & Deduplication

1. **Deduplicate & Create Issue (Only When Issue Tracking Is Active):**
   - Search existing open/recent GitHub Issues (and `.ai/staging/` if GitHub is offline) to verify the request does not duplicate an existing issue; attach to a matching Issue ID if found.
   - Otherwise, create a new issue using `.github/ISSUE_TEMPLATE/` (`feature_proposal.yml` -> `spec-pending` or `bug_report.yml` -> `triage`).
2. **Resolve Scoped `.spec/` Context (Always):** Query `.spec/graph.json` via `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1` (PowerShell 7.4+) to resolve target spec IDs (`<layer>/<slug>`) and dependencies, and define `Explicit Non-Goals` + initial `Given-When-Then` criteria (in the issue or directly in the plan artifact when issue tracking is omitted).
3. **Capture-Only Exit:** If the user only requested logging/triaging an idea for the backlog (when issue tracking is active), stop after returning the Issue ID/URL and resolved spec IDs. Otherwise, load `.spec/constitution.md` and applicable `.spec/standards/` and proceed to Phase 1.

---

## Phase 1: Plan 1 (Specification & Architecture Design)

1. Query affected specs and standards using PowerShell 7.4+:
   - `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1 -QuerySpecId <id>` (or `-ForPaths <paths>`; add `-SliceObjects` with `-ObjectNames` or `-ForPaths` for guarded object-scoped projection with `NodeInvariants` on omitted `shared/*.md` files; `-QuerySpecId standards/<id>` also surfaces `applies_to` reverse dependents in `DependedOnBy`)
2. Determine whether any `.spec/` files or `.schema.json` contracts must be created or modified:
   - **If `.spec/` changes ARE required:**
     1. Create a Plan 1 artifact (`implementation_plan.md` with `RequestFeedback: true`) detailing proposed `.spec/` and `.spec/graph.json` updates (RFC 2119 keywords, `Given-When-Then` scenarios, `Explicit Non-Goals`, State-File Principle).
     2. Stop tool calls and await user approval before modifying `.spec/` or creating the issue/feature branch (`git checkout -b <short-slug>-#<issue-number>` when issue tracking is active, or `<short-slug>`).
     3. After Plan 1 approval, create the branch (if needed), apply `.spec/` updates, and proceed to **Phase 2** (when issue tracking is active, keep the issue labeled `spec-pending` until Phase 2 `/spec-review` passes).
   - **Combined Gate Exception (Zero `.spec/` Changes):**
     - If the task is purely an implementation, bug fix (`Bad Code` / `Bad Test`), or doc/refactor task that requires **zero** changes to `.spec/` files or `.schema.json` contracts, you **MAY combine Plan 1 and Plan 2 into a single `implementation_plan.md` approval gate** in Phase 3a.
     - When using this exception, you **MUST** display a prominent notice/warning at the top of the plan and in your chat message stating that Plan 1 and Plan 2 were combined because zero `.spec/` contracts changed.

---

## Phase 2: Two-Tier Spec Review

Whenever `.spec/` files or `.schema.json` contracts are created or modified, run `/spec-review` before drafting Plan 2:

1. **Tier 1 (Deterministic, 0 tokens):** Run `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1 -ChangedSpecIds <ids>` (PowerShell 7.4+)—plus `-VerifyContracts` when `schema_objects` bindings exist—to validate `.spec/graph.schema.json` and strict offline Draft 2020-12 schemas/fixtures (via PS 7.4+ bundled `JsonSchema.Net` with `RequireFormatValidation = $true` and offline `SchemaRegistry`, zero external Python dependencies), Markdown-to-`graph.json` parity, orphan files, DAG layering, `owns_state` / `shared_writes` / `seed_only_tables` rules, `schema_objects` bindings (including SQL objects, public/protected C# members, `.schema.json` <-> `csharp_dto` / `csharp_type` property alignment excluding `csharp_service`, C# interfaces, and PowerShell cmdlets), and transitive blast radius (`depended_on_by` + `reads_state`). Run with `-WriteCompact` if `graph.json` needs compact formatting.
2. **Tier 2 (Scoped LLM):** Review ONLY the modified spec(s) and Tier 1-flagged neighbors for semantic contradictions, state-file violations, and RFC 2119 clarity.

**Gate:** Do NOT proceed to Phase 3 until both Tier 1 and Tier 2 pass. Once passed (when issue tracking is active), transition the issue label from `spec-pending` (or `triage`) to `spec-approved`.

---

## Phase 3: Plan 2 (Implementation, Verification & `Docs/` Sync)

### 3a. Implementation Plan & Mandatory Approval Gate
1. Create `implementation_plan.md` with `RequestFeedback: true` mapping:
   - Approved spec requirements and `.schema.json` contracts -> target source files.
   - `Given-When-Then` scenarios -> planned unit and contract validation tests.
   - Affected `Docs/` files -> planned documentation updates.
2. **Strict File Modification Freeze:** Do NOT edit source, test, or configuration files until the user explicitly approves the plan. Stop tool calls immediately after writing the plan with `RequestFeedback: true`. Once approved (when issue tracking is active), transition the issue label from `spec-approved` (or `spec-pending` / `triage` for Combined Gate) to `implementation needed`.

### 3b. Execution, Unit Tests & Test Failure Triage
1. Before starting Phase 3b code edits, commit (or stage/preserve separately) all approved Phase 1/2 `.spec/` edits so provisional Phase 3b code changes remain cleanly isolated on top of approved specs. Implement approved changes in small, single-purpose increments.
2. Write or update **mandatory unit and contract tests** covering all `Given-When-Then` scenarios and `.schema.json` contracts.
3. Run the relevant test suite(s) and verify all tests pass.
4. **Test Failure Triage** (classify every failure into **exactly one** category):
   - **Bad Code:** Implementation violates `.spec/` or `.schema.json` -> fix code and re-run tests.
   - **Bad Test:** Test setup/mock/assertion contradicts `.spec/` -> fix test and re-run tests.
   - **Spec Gap:** `.spec/` is ambiguous, incomplete, or contradicted by a valid edge case -> **HALT code edits immediately.** Because Phase 1/2 `.spec/` edits MUST already be committed (or staged/preserved separately) before starting Phase 3b code edits, running `git stash -u` + `git reset --hard` for uncommitted tracked/untracked changes isolates and discards only the provisional Phase 3b code changes without wiping approved Phase 1/2 `.spec/` edits (never use `git reset --soft`, which leaves broken code staged in the index while editing `.spec/`; for already-committed code increments, use `git revert <commit>` or a clean reverting commit). When issue tracking is active, explicitly roll back the issue label (`implementation needed` -> `spec-pending`, removing `spec-approved` if present) before returning to **Phase 1 & Phase 2 (`/spec-review`)**, then obtain Plan 2 re-approval before resuming code edits.

### 3c. Spec Alignment Review (Diff vs. `.spec/`)
Run `/spec-alignment-review` (`pwsh -NoProfile -File scripts/Test-SpecGraph.ps1 -ForPaths <changed-paths> -NoConsumers`, spawning an isolated read-only subagent for **Pass 1**—or opening a fresh/clean session loading only `git diff` on single-session agents without subagent support—so the diff summary is written before loading `.spec/features/`):
- **Missing in Code / Behavioral Drift / Unintended Code** -> return to **Phase 3b**.
- **Spec Drift / Spec Ambiguity** -> **HALT code edits immediately.** Because Phase 1/2 `.spec/` edits MUST already be committed (or staged/preserved separately) before starting Phase 3b code edits, isolate uncommitted provisional Phase 3b diffs cleanly via `git stash -u` + `git reset --hard` (never `git reset --soft`) without wiping approved `.spec/` edits—or revert already-committed code increments via `git revert` / a reverting commit—explicitly roll back the issue label (`implementation needed` -> `spec-pending`) when issue tracking is active, and return to **Phase 1 & Phase 2 (`/spec-review`)**.
- **Scope Beyond the Issue** -> return to **Phase 0** to update or split the GitHub Issue (when issue tracking is active) or split the task scope.

### 3d. Documentation Sync & Final Verification
1. Run `/update-docs` to synchronize `Docs/` with any `.spec/features/` or `.spec/architecture/` changes.
2. Re-run `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1` (PowerShell 7.4+) in read-only verification mode (including `-VerifyContracts` when `schema_objects` are present) alongside the full test suite after final edits (never mutate `graph.json` post-review).
3. Report the summary of changes, verified test results, alignment verdict, and updated `Docs/` paths (and post the closing walkthrough to the GitHub Issue when issue tracking is active).
