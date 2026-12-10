---
name: repo-sync
description: Flushes locally staged offline issue updates and walkthroughs from .ai/staging/ to GitHub once connectivity returns, then cleans up synced staging files.
---

# Repo Sync Capability

## When to Use (Triggers)

- Whenever GitHub issue tracking is active (`.ai/agent-rules/issue-work-cycle.md` present), `.ai/staging/` is non-empty, and GitHub connectivity (MCP or `gh` CLI) is available, or on user request.

## Instructions

1. **Inspect `.ai/staging/`:** Check for `pending_updates.json`, `issue_*_pending.md`, and `issue_*_walkthrough.md`.
2. **Replay Sequentially (Correlation Resolution First):**
   - For `pending_updates.json`: replay queued `issue_create` entries first, recording the returned remote `issue_number` in an in-memory map (`correlation_id -> issue_number`), then resolve any queued `issue_comment` / `issue_update` / `issue_<correlation_id>_*.md` payloads to that real `#<issue_number>`.
   - For `issue_<id>_pending.md` / `issue_<id>_walkthrough.md`: post the contents as a comment on issue `#<id>` and apply any pending label transitions.
3. **Verify & Clean Up:** Only after confirming each remote GitHub write succeeded, delete the synced staging file (or remove synced entries from `pending_updates.json`).
