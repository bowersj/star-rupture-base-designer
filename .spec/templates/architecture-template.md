# Architecture: [System / Domain Name]

> **Logical ID:** `architecture/<arch-id>` | **Reference Rule:** Link downward only to `shared/` (never `features/`) | Declarative end-state only.

## Overview

[High-level summary of the architectural domain, component topology, and pinned runtime/stack versions.]

## Components & Boundaries

- **Component A:** [Responsibility, isolation boundary, and owned resources]
- **Component B:** [Responsibility, isolation boundary, and owned resources]

## Contracts & Constraints

- **Code-Anchored Contracts (`schema_objects` / `defines_schema`):** [Bind authoritative SQL DDL, views, procedures, or DTOs to `src/` via `schema_objects` in `.spec/graph.json`; do NOT hand-duplicate static DDL or DTO signature blocks here.]
- **State Ownership:** [Declare `shared_writes` / `owns_state` / `reads_state` / `seed_only_tables` boundaries when applicable, or `None`.]
- **REQ-1 / INV-1 (Interfaces & Behavioral Constraints):** [Protocol, transport, serialization, error-envelope, and architectural invariants]
- **Runtime & Non-Functional Constraints:** [Pinned versions, security, concurrency, latency, or deployment invariants]

## Related Shared Specs

- `shared/<shared-id>` — [../shared/<shared-id>.md](../shared/<shared-id>.md)
