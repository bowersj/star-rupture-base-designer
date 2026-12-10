# Feature Spec: [Feature Name]

> **Logical ID:** `features/<feature-id>` | **Reference Rule:** Link downward only (`architecture/`, `shared/`); no feature-to-feature contracts | Declarative end-state only.

## Context / Goal

- **Objective:** [1-3 sentences stating the singular outcome this feature delivers.]
- **Depends On (Logical IDs):**
  - `architecture/<arch-id>` — [../architecture/<arch-id>.md](../architecture/<arch-id>.md)
  - `shared/<shared-id>` — [../shared/<shared-id>.md](../shared/<shared-id>.md)

## Requirements

- **REQ-1:** [Declarative functional or behavioral requirement]
- **REQ-2:** [Declarative functional or behavioral requirement]

## Data & API Boundaries

- **Input Contract:** [Reference `shared/<name>.schema.json` or bind authoritative `src/` DTOs/objects via `schema_objects` in `.spec/graph.json`—do NOT hand-duplicate static DDL or DTO signature blocks.]
- `schema_objects`: [Authoritative `src/` tables/views/procedures/DTOs bound in `graph.json`, or `None`]
- `owns_state`: [Runtime tables/stores exclusively mutated by this feature, or `None`]
- `shared_writes`: [Multi-writer tables intentionally mutated alongside sibling specs (never colliding with `owns_state`), or `None`]
- `reads_state`: [Tables/stores read by this feature, or `None`]
- `seed_only_tables`: [Seed/migration-only tables excluded from runtime write ownership, or `None`]
- **Success State:** [Expected return shape, status, or behavioral side-effect (`REQ-*` / `INV-*`)]
- **Failure State:** [Exact error payload, exit code, HTTP status, or exception contract]

## Orchestration Acceptance Criteria (Given-When-Then)

- **Scenario 1 (Happy Path):** **Given** [precondition], **When** [action], **Then** [outcome].
- **Scenario 2 (Failure Path):** **Given** [invalid input/failure], **When** [action], **Then** [rejection & state preservation].

## Explicit Non-Goals

- **Out of Scope:** [Adjacent capabilities explicitly excluded from this feature]

## Test & Doc Impact

- **Tests:** [Target test files and contract scenarios required to pass]
- **Docs (`Docs/`):** [Affected `Docs/` files, or `None`]
