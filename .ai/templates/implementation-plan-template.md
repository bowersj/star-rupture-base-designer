# Implementation Plan Template

> **[Optional Combined-Gate Notice — include ONLY when zero `.spec/` files change]:**
> Plan 1 and Plan 2 are combined into a single approval gate because zero `.spec/` or `.schema.json` contracts are modified by this task.

## Metadata & Scoped Context

- **GitHub Issue:** `#<issue-id>`
- **Plan Phase:** `Plan 1 (.spec/ updates)` | `Plan 2 (Implementation)` | `Combined (Zero .spec/ changes)`
- **Target Spec IDs (`QuerySpecId` / `ForPaths` output):**
  - `<layer>/<slug>` — `.spec/<layer>/<slug>.md`
- **Applicable Standards (`applies_to`):**
  - `standards/<slug>` — `.spec/standards/<slug>.md`

## Objective & Explicit Non-Goals

- **Objective:** [State the change being made and the deterministic outcome it produces.]
- **Explicit Non-Goals:** [List adjacent work and behaviors strictly out of scope.]

## Requirement & Schema Mapping

| Spec Requirement / Schema Contract | Target File(s) | Planned Change |
| :--- | :--- | :--- |
| `<layer>/<slug>` (`REQ-1` / `.schema.json`) | `src/...` | [Exact change] |

## Verification & Test Matrix (`Given-When-Then`)

| Spec Scenario | Test File | Verification Type |
| :--- | :--- | :--- |
| `Scenario 1` | `tests/...` | Unit / Schema Contract |

## Documentation Impact (`Docs/`)

- [List `Docs/` files to update, or `None` with brief justification.]
