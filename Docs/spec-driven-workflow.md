# Spec-Driven Development Guide

Human onboarding overview of how specifications (`.spec/`), AI execution workflows (`.ai/`), and user documentation (`Docs/`) work together in this repository. For exact agent execution gates, tool invocations, and checklists, see [../.ai/workflows/spec-driven-workflow.md](../.ai/workflows/spec-driven-workflow.md).

## Document Separation

| Artifact | Purpose | Lifecycle |
| :--- | :--- | :--- |
| **GitHub Issues & PRs** | Proposals, bugs, migration deltas, and discussion history | Temporal ledger (closed after merge) |
| **`.spec/`** | Declarative current/target end-state contracts and `Given-When-Then` criteria | State-only (`State-File Principle`; no changelogs) |
| **`.ai/`** | Agent rules, workflows, capabilities, and vendor links | AI execution layer (`AGENTS.md` entry point) |
| **`Docs/`** | Human-facing guides, setup, and operational documentation | Synchronized with `.spec/` changes |

## 5-Layer Stack & Reference Direction

1. **`.spec/constitution.md`** — Root governance and repository invariants.
2. **`.spec/standards/`** — Cross-cutting coding/security/testing rules scoped via `applies_to`.
3. **`.spec/features/`** — End-to-end feature contracts (no feature-to-feature links).
4. **`.spec/architecture/`** — System topology and database-wide architectural rules (may reference `shared/` only).
5. **`.spec/shared/`** — Terminal leaf packages, schemas (`<name>.schema.json`), and domain concepts (`kind: "concept"`), with acyclic `shared -> shared` links only.

Links point downward only. `.spec/graph.json` tracks `depends_on`, `defines_schema`, `owns_state`, `reads_state`, `applies_to`, and `code_paths`, while `scripts/Test-SpecGraph.ps1` (PowerShell 7.4+) computes reverse consumers dynamically.

## Lifecycle Summary

```text
Phase 0: Issue Triage (`spec-pending` / `triage`, read-only)
   -> Phase 1: Plan 1 Approval -> Create Branch & Author `.spec/`
   -> Phase 2: Two-Tier `/spec-review` (Tier 1 validator + Tier 2 semantic check)
   -> Phase 3: Plan 2 Approval (`implementation needed`) -> Code, Tests, Isolated Pass-1/2 Alignment Review & `Docs/` Sync
```

*(Tasks with zero `.spec/` or `.schema.json` changes use the Combined Gate exception in Phase 3a with an explicit notice.)*
