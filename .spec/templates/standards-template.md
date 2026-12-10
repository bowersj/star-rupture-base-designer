---
applies_to: ["**/*"]
---

# Standard: [Standard Name]

> **Logical ID:** `standards/<standard-id>` | Declarative end-state only.

## Standard & Applicability

- **Purpose:** [Quality, security, or engineering property guaranteed by this standard.]
- **Scope (`applies_to`):** [Files, languages, or layers matched by `applies_to`]
- **Exceptions:** [State `"None permitted"` or enumerate narrow verifiable exceptions]

## Dependencies

*(Omit if zero `architecture/` or `shared/` references.)*

- `architecture/<arch-id>` — [../architecture/<arch-id>.md](../architecture/<arch-id>.md)

## Mandatory Rules & Anti-Patterns

- **RULE-1 / REQ-1:** [Concrete, testable requirement or behavioral invariant (`INV-*`)]
- **ANTI-1:** [Explicitly prohibited pattern and why it violates the standard—e.g., hand-duplicating static SQL DDL or DTO signature blocks in Markdown when bound via `schema_objects` in `.spec/graph.json`]

## Verification

- **Automated Checks & Review Gate:** [Linters, static analyzers, `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1 -VerifyContracts`, schema validators, unit tests, or review gates]
