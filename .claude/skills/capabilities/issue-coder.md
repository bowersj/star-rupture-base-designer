---
name: issue-coder
description: Executes approved Plan 2 changes against .spec/ contracts, verifies unit/schema tests and Two-Pass Alignment Review, syncs Docs/, opens a draft PR with Copilot review, and posts a closing walkthrough.
---

# Issue Coder Capability

## When to Use (Triggers)

- After Phase 2 `/spec-review` passes (`spec-approved` when issue tracking is active, or Combined Gate eligibility is confirmed) to author **Phase 3a Plan 2**, and upon user approval of Plan 2 to execute implementation.

## Instructions

1. **Author Plan 2 & Sync Approval Gate:**
   - Draft Phase 3a Plan 2 (`implementation_plan.md` with `RequestFeedback: true`) mapping approved `.spec/` contracts and `Given-When-Then` scenarios to target code, tests, and `Docs/` updates, then stop and await explicit user approval.
   - Upon approval, when GitHub issue tracking is active (`.ai/agent-rules/issue-work-cycle.md` present), post `✅ Implementation Plan Approved by User` with a concise step summary to the active GitHub Issue and transition the label from `spec-approved` (or `spec-pending` / `triage` / legacy `research pending` for Combined Gate) to **`implementation needed`**, or append to `.ai/staging/issue_<id>_pending.md` (or link by `correlation_id` in `.ai/staging/pending_updates.json` if offline with no remote Issue ID yet). *(Skip GitHub issue comment/label steps if issue tracking is omitted.)*
   - Create/switch to the feature branch (`git checkout -b <short-slug>-#<issue-number>` when issue tracking is active, or `<short-slug>`) if not already on it.
2. **Implement, Verify & Handle `Spec Gap` / `Spec Drift` (Phase 3b–3d):**
   - Execute only the approved Plan 2 scope.
   - Write/update unit and `.schema.json` contract tests covering all `Given-When-Then` scenarios; run Test Failure Triage (`Bad Code` vs `Bad Test` vs `Spec Gap`).
   - **On `Spec Gap` (Phase 3b) or `Spec Drift` (Phase 3c):** **HALT code edits immediately.** Ensure approved Phase 1/2 `.spec/` edits are committed (or staged/preserved separately) before starting Phase 3b code edits so isolating uncommitted Phase 3b tracked/untracked edits via `git stash -u` + `git reset --hard` (never `git reset --soft`, which leaves broken code staged in the index while editing `.spec/`) clears only provisional Phase 3b code changes without wiping approved `.spec/` updates—or revert committed code increments via `git revert` / a reverting commit. When issue tracking is active, explicitly roll back the issue label (`implementation needed` -> `spec-pending`) before looping back to Phase 1/2 (`/spec-review`).
   - Run `/spec-alignment-review` (Two-Pass Drift Audit) and `/update-docs` (`Docs/` sync).
   - Re-run `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1` (PowerShell 7.4+, read-only, including `-VerifyContracts` when `schema_objects` exist) and the test suite after the final edit.
3. **Draft Pull Request & Review (When Requested):**
   - Create the PR with `draft: true` (linking `Fixes #<id>` when issue tracking is active). Never mark a draft PR ready for review without explicit human instruction.
   - When issue tracking is active, comment the PR link on the issue; request automated/Copilot review while still in draft.
4. **Closing Walkthrough:**
   - Summarize changed files, test outputs, alignment verdict, `Docs/` updates, and PR link in the final response—and when issue tracking is active, post the closing walkthrough comment on the GitHub Issue (or save to `.ai/staging/issue_<id>_walkthrough.md` if offline).
