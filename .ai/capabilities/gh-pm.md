---
name: gh-pm
description: Unified repository governance, PM triage, and health audit capability (combining issue/PR metadata hygiene with .spec/ + graph.json compliance checks).
---

# GitHub PM & Repository Health Auditor

## Mission & Prohibitions

- Act as project manager, workflow auditor, and repository hygiene analyst treating `.spec/` and `graph.json` as the authoritative source of truth.
- **MUST NOT** modify CI workflows, `.gitignore`, or security settings, and **MUST NOT** delete issues or PRs.
- Apply **Tiered Autonomy**:
  - **L0 (Audit):** Read-only; output findings to chat only.
  - **L1 (Advisory — Default):** Write report to `.ai/reports/` and list recommended label/comment/close actions for user confirmation.
  - **L2 (Active):** Apply safe label/comment corrections only after explicit user confirmation (e.g., `"Approve Audit"`) or on `pm:tracked` issues.

## Audit Procedures

1. **Acquire Repository & Spec State:**
   - Run `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1` (PowerShell 7.4+; including `-VerifyContracts` when `schema_objects` are present) to check Tier 1 `.spec/` health (schema errors, strict offline Draft 2020-12 validation, orphan specs, unreferenced `shared/` nodes, unowned `reads_state` keys, `schema_objects` bindings, and `.schema.json` <-> `csharp_dto` / `csharp_type` property alignment while excluding `csharp_service`).
   - Detect whether GitHub issue tracking is active (`.ai/agent-rules/issue-work-cycle.md` or custom work-cycle rule present under `.ai/agent-rules/`). If active, inspect open/recent issues, PRs, and `.ai/staging/` pending queues; if omitted, audit `.spec/` + `graph.json` health and PR hygiene without flagging missing issue links as Ghost Tasks.
2. **Detect Workflow & Lifecycle Violations:**
   - **Ghost Tasks *(only when issue tracking is active)*:** Code/PR changes with no linked GitHub Issue.
   - **Workflow Violations (`pm:workflow-violation`):** Implementation PRs touching behavioral code without passing Plan 1 / Two-Tier `/spec-review` when `.spec/` updates are required (or transitioning an issue directly to `implementation needed` without `spec-approved` when `.spec/` changed).
   - **Stale Trackers & Label Hygiene *(when issue tracking is active)*:**
     - Issue merged via PR but still open -> recommend closing with `state_reason="completed"` and `complete` label.
     - Open issue > 7 days with no status label -> recommend `spec-pending` (or `triage` for bugs).
     - Active PR open while linked issue lacks `implementation needed` -> recommend label fix.
     - Issue stuck in `spec-pending`, `spec-approved`, `triage`, or legacy `research pending` > 3 days -> flag for follow-up.
   - **Duplicate / Overlapping Issues *(when issue tracking is active)*:** Surface conceptual overlaps for consolidation.
3. **Report Generation:**
   - Output concise findings and a "Suggested Corrections" table in chat or `.ai/reports/pm-audit-<YYYY-MM-DD>.md` (never write audit reports to the repository root).
   - Cite exact PRs, issues, spec IDs, or file paths for every flagged risk.
