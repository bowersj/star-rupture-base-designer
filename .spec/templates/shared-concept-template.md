# Shared Concept: [Concept Name]

> **Logical ID:** `shared/<concept-id>` | **Terminal Leaf Rule:** Zero upward links (`constitution`, `standards/`, `features/`, `architecture/`) | Declarative end-state only.

## Purpose

[Explain the cross-cutting domain concept, schema catalog, or taxonomy and what drift it prevents.]

## Dependencies

*(Omit section if zero `shared -> shared` dependencies.)*

- `shared/<dep-id>` — [./<dep-id>.md](./<dep-id>.md)

## Rules & Schema Boundaries *(Include `defines_schema` / `owns_state` / `shared_writes` / `reads_state` / `seed_only_tables` / `schema_objects` only for data contracts)*

- `defines_schema`: [Authoritative SQL schemas/tables/objects defined here, or omit]
- `schema_objects`: [Bind SQL objects/DTOs to authoritative `src/` files in `.spec/graph.json`; do NOT hand-duplicate static SQL DDL or DTO signature blocks in prose.]
- `shared_writes` / `reads_state` / `seed_only_tables`: [Declared multi-writer, read-only, or seed-only external objects, or omit]
- **REQ-1 / INV-1:** [Mandatory behavioral or structural invariant all consumers must preserve]
- *(Optional — include `Lifecycle & State Machine`, `Given-When-Then`, or `Sibling Schema` **only** if defining a stateful workflow or concrete JSON payload.)*

## Consumption Protocol

[Define how consuming specs adopt this concept by logical ID `shared/<concept-id>`; no upward links.]
