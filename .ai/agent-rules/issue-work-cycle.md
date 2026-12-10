# Opt-In Agent Rule: GitHub Issue Work-Cycle & Offline Staging

> **Usage (Opt-In Activation):** Keeping this file (or a repo-customized rule) under `.ai/agent-rules/` activates mandatory GitHub Issue tracking, label gates, and offline `.ai/staging/` persistence for the repository. Repositories not using GitHub Issues may customize or remove it under `.ai/agent-rules/` (which is preserved in `userAuthoredRoots`), in which case GitHub issue creation, commenting, and labeling gates are skipped.

## 1. Mandatory Issue Association

- Identify an active GitHub Issue ID before modifying `.spec/` or source files (or running state-mutating commands such as `git checkout -b`).
- If no matching issue exists, run the `issue-triage` capability in `.ai/capabilities/issue-triage.md` first (or queue using a deterministic `local-<YYYYMMDDHHmmss>-<slug>` correlation ID if GitHub is offline).

## 2. Implementation Approval Gate & Label Progression

Standardized issue status labels:
- `spec-pending` (or `triage` for newly filed bugs): awaiting Phase 1 `.spec/` authoring and Phase 2 `/spec-review`.
- `spec-approved`: Phase 2 `/spec-review` passed (or Combined-Gate eligibility confirmed); ready for Phase 3a Plan 2 authoring.
- `implementation needed`: Plan 2 approved; active code execution.

When the user approves an `implementation_plan.md` artifact (`RequestFeedback: true`):
1. **Plan 1 Only (`.spec/` design edits):** Post a comment to the active GitHub Issue (`✅ Spec Plan 1 Approved by User. Beginning .spec/ updates: [concise summary]`) and keep the issue labeled `spec-pending` while updating `.spec/`. Once Tier 1 & Tier 2 `/spec-review` pass, transition the label to `spec-approved` (do **not** apply `implementation needed` until Plan 2 is approved).
2. **Plan 2 or Combined Gate (code/test/template execution):** Post `✅ Implementation Plan Approved by User. Beginning execution of the following steps: [concise summary]` and update the issue label from `spec-approved` (or `spec-pending` / `triage` / legacy `research pending` for Combined Gate) to `implementation needed`.
3. **Spec Gap / Spec Drift Rollback:** If Phase 3b/3c halts due to a `Spec Gap` or `Spec Drift`, isolate/revert code changes and roll the label back from `implementation needed` to `spec-pending` before returning to Phase 1.

## 3. Offline Persistence & Sync Priority

1. If GitHub tooling is unavailable, create a deterministic correlation ID (`local-<YYYYMMDDHHmmss>-<slug>`), append queued payloads (`issue_create`, `issue_comment`, `issue_update`) to `.ai/staging/pending_updates.json` (or `.ai/staging/issue_<id>_pending.md` when an Issue ID already exists), and notify the user that updates are staged locally.
2. When GitHub connectivity is restored and `.ai/staging/` is non-empty, prompt to run `repo-sync` (`.ai/capabilities/repo-sync.md`) **before** starting new tasks so local correlation IDs resolve to real GitHub Issue numbers first.

## 4. Completion Walkthrough Hygiene

A task is not complete until a closing walkthrough comment (changed files, PR link if applicable, test verification results, alignment verdict, and `Docs/` updates) is posted to the GitHub Issue (or staged in `.ai/staging/` if offline).
