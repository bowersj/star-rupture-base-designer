# Shared Package: [Package Name]

> **Logical ID:** `shared/<package-id>` | **Terminal Leaf Rule:** Zero upward links (`constitution`, `standards/`, `features/`, `architecture/`) | Declarative end-state only.

## Purpose

[Concise statement of the reusable package domain, responsibility, and boundary.]

- **Module / Package Path:** [e.g., `src/shared/<package>/`]
- **Execution / Permission Context:** [e.g., pure function, unprivileged worker, scoped API client]

## Dependencies

*(Omit section if zero `shared -> shared` dependencies.)*

- `shared/<dep-id>` — [./<dep-id>.md](./<dep-id>.md)

## Contract / Sibling Schema

- **Sibling Schema:** [1:1 Draft 2020-12 JSON Schema at `<package-id>.schema.json`](./<package-id>.schema.json) *(Only include for concrete serialized wire/API payloads; set `"kind": "concept"` or `"kind": "index"` in `graph.json` otherwise.)*
- **Code-Anchored Contracts (`schema_objects`):** [Bind authoritative `src/` DTOs/types/SQL objects in `graph.json`—do NOT hand-duplicate static DTO signature or DDL blocks here.]
- **State Boundaries (`owns_state` / `shared_writes` / `reads_state`):** [Declare only if the package mutates or reads persisted state; otherwise omit.]
- **Lifecycle & State Machine *(include only if stateful)*:** [Valid/invalid state transitions]
- **Acceptance Criteria *(include only if behavioral)*:**
  - **REQ-1:** **Given** [input], **When** [executed], **Then** [output or rejection].

## Semantic Invariants

- **INV-1:** [Invariant that must always hold regardless of caller]

## Consumption Protocol

[Minimal literal invocation or import pattern for downstream consumers; no upward links.]
