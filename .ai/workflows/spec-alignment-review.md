---
description: Use when auditing whether implementation code and .spec/ match (top-down spec-to-code, bottom-up code-to-spec, or Two-Pass Drift Audit on a diff). Do not use for spec-to-spec contradiction checks (use spec-review) or starting new feature/bug work (use spec-driven-workflow).
---

# Spec Alignment Review

Use this workflow to audit whether `.spec/` and the codebase remain aligned, either on-demand (PR/`git diff` review, pre-release check) or during Phase 3c of `/spec-driven-workflow`.

## Boundaries

- **MUST NOT** modify source code or `.spec/` files during the audit itself; report findings and route fixes through `/spec-driven-workflow`.
- **MUST** use the Two-Pass Drift Audit (Pass 1: neutral diff summary without reading `.spec/`; Pass 2: compare summary against `.spec/` `Given-When-Then`) when auditing complex diffs to prevent confirmation bias. When invoked inside Phase 3c—or any session that has already read `.spec/`—**MUST** spawn a fresh read-only subagent to execute Pass 1 (with only `git diff` loaded, zero `.spec/` files). On single-session agents without subagent support (e.g., Copilot / `CODEX.md`), do **not** run Pass 1 inside a session that already read `.spec/` in Phases 1–3b: open a **fresh/clean session** for Pass 1 loading **only** `git diff` to write the factual summary, then run Pass 2 in a session with `.spec/` loaded. (Only a brand-new standalone audit session that has never loaded `.spec/` may run Pass 1 before Pass 2 sequentially.)

## Context Discovery (0-Token Path Query)

Before reading specs manually, resolve governing specs and standards from changed source paths using `-NoConsumers` by default for single-file drift audits (requires PowerShell 7.4+):

```powershell
pwsh -NoProfile -File scripts/Test-SpecGraph.ps1 -ForPaths <path1>,<path2> -NoConsumers
```

*(Add `-SliceObjects` to project matched `##### <Object>` sections plus `NodeInvariants` when sliced `shared/*.md` files are omitted from `ContextFiles`; when querying by spec ID, pass `-ObjectNames` to avoid skipping unscoped multi-object slices beyond `10` objects; omit `-NoConsumers` only when performing a multi-consumer blast-radius impact audit; add `-IncludeStateNeighbors` only when persisted state contracts change.)*

---

## Mode A: Top-Down Audit (Spec -> Code)

Verify that every specification requirement is faithfully implemented:

1. Load the target `.spec/features/`, `.spec/architecture/`, `.spec/standards/`, and `.schema.json` contract files resolved by the graph query.
2. For each RFC 2119 requirement (`MUST`, `SHOULD`) and `Given-When-Then` scenario:
   - Locate the implementing code path.
   - Locate the verifying unit/contract test.
3. Flag any requirement that is missing, partially implemented, or lacks test coverage.

---

## Mode B: Bottom-Up Audit (Code -> Spec)

Verify that the codebase does not contain undocumented or divergent behavior:

1. Inspect the target source files or recent `git diff`.
2. Identify public interfaces, state mutations, error/edge-case handling, configuration flags, or schema changes.
3. Cross-check each behavior against `.spec/features/`, `.spec/architecture/`, and `.schema.json`.
4. Classify any undocumented behavior as:
   - **Spec Drift:** Intended behavior missing from `.spec/` -> update `.spec/` via `/spec-driven-workflow` Phase 1/2.
   - **Unintended Code:** Accidental or out-of-scope behavior -> remove or revert the code.

---

## Two-Pass Drift Audit (Anti-Bias Diff Review)

When auditing a PR or code diff against specs, use two isolated passes to avoid confirmation bias:

1. **Pass 1 (Neutral Factual Summary — Unprimed Session Only):**
   - Execute in a fresh read-only subagent (or a **fresh/clean session** on single-session agents without subagent support; never reuse a session that already read `.spec/` in Phases 1–3b).
   - Inspect ONLY `git diff` (zero `.spec/` files loaded).
   - Write a neutral, factual summary of what the code actually does: inputs, outputs, state mutations, side effects, and edge-case branches.
2. **Pass 2 (Spec Comparison):**
   - Load the relevant `.spec/features/` `Given-When-Then` scenarios and `.schema.json` contracts.
   - Compare the Pass 1 factual summary against the spec scenarios line by line to surface subtle behavioral mismatches.

---

## Audit Report Format

Summarize findings using these categories:

- **Aligned:** Spec and code match with test coverage.
- **Missing in Code:** Specified in `.spec/` but not implemented or tested.
- **Undocumented in Spec:** Implemented in code but absent from `.spec/`.
- **Behavioral Drift:** Code behavior diverges from `.spec/` `Given-When-Then` or `.schema.json`.

Recommend next actions:
- During active issue Phase 3c: route fixes per `/spec-driven-workflow` and `/update-docs`.
- During standalone PR or repository drift audits (no active issue tracking the drift): when GitHub issue tracking is active (`.ai/agent-rules/issue-work-cycle.md` present), create or append a `[Spec Drift]` GitHub Issue using `.ai/capabilities/issue-triage.md` citing each **Behavioral Drift** or **Undocumented in Spec** finding before editing `.spec/` or code.
