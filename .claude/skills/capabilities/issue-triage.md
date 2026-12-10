---
name: issue-triage
description: Captures ideas, feature proposals, and bug reports as deduplicated GitHub Issues with resolved .spec/graph.json logical IDs, Explicit Non-Goals, and Given-When-Then criteria.
---

# Issue Triage Capability

> **Activation Gate:** Applies when GitHub issue tracking is active in the repository (`.ai/agent-rules/issue-work-cycle.md` or a repo-customized work-cycle rule exists in `.ai/agent-rules/`). When omitted, skip GitHub issue creation and run Phase 0 as local read-only context discovery.

## When to Use (Triggers)

- Starting Phase 0 of `/spec-driven-workflow` when GitHub issue tracking is active and no active Issue ID is assigned.
- Capturing a backlog feature idea or bug report from chat.

## Instructions

1. **Deduplicate First:** Search open and recently closed GitHub Issues (and `.ai/staging/` if GitHub is offline) for matching scope.
   - If a matching issue exists, confirm with the user and append a `[APPENDED IDEA]` comment rather than creating a duplicate.
2. **Resolve `.spec/` Context (Read-Only):** Query `.spec/graph.json` via `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1 -ForPaths <paths>` (PowerShell 7.4+, or inspect `.spec/constitution.md`) to identify target `<layer>/<slug>` IDs and `depends_on` relationships.
3. **Create Issue (If New):**
   - Use `.github/ISSUE_TEMPLATE/feature_proposal.yml` (`labels: ["feature", "spec-pending"]`) or `.github/ISSUE_TEMPLATE/bug_report.yml` (`labels: ["bug", "triage"]`; transition confirmed bugs needing `.spec/` changes to `spec-pending`, or `spec-approved` when Combined-Gate eligible with zero `.spec/` changes).
   - Populate `Problem Statement`, `Target .spec/ IDs`, `Explicit Non-Goals`, and initial `Given-When-Then` acceptance criteria.
4. **Offline Fallback:** If GitHub is unavailable, record the staged issue payload in `.ai/staging/pending_updates.json` with a deterministic correlation key (`"correlation_id": "local-<YYYYMMDDHHmmss>-<slug>"`, linking any downstream `issue_comment` / `issue_update` entries to that `correlation_id`) and notify the user.
5. **Defer Branch Creation Until Plan Approval:** Do **not** run `git checkout -b` during Phase 0 triage (which violates the `AGENTS.md` pre-plan freeze); create the issue branch (`git checkout -b <short-slug>-#<issue-number>`) immediately after the user approves Plan 1 (or the Combined Gate in Phase 3a).
