---
description: Two-Tier Phase 2 Regression check combining deterministic spec-graph/schema validation (0 tokens) with scoped LLM semantic review of transitive graph and state neighbors. Use whenever .spec/ files change or for standalone spec consistency and blast-radius checks. Do not use for code-vs-spec drift audits (use spec-alignment-review).
---

# Spec Review (Two-Tier Phase 2 Regression)

Run this workflow whenever specifications in `.spec/` are created or modified, when Phase 2 of `/spec-driven-workflow` is reached before drafting Plan 2, or when a user requests a standalone spec consistency or blast-radius check.

## Boundaries

- **MUST** run Tier 1 (`pwsh -NoProfile -File scripts/Test-SpecGraph.ps1`, requiring PowerShell 7.4+) before Tier 2; halt immediately if Tier 1 fails.
- **MUST** scope Tier 2 context strictly to the modified spec(s) and Tier 1-flagged graph/state neighbors (`-QuerySpecId`). Do not load unrelated specs.
- **MUST** reject state-file violations (changelogs/historical prose) and ambiguous non-RFC-2119 requirements.

## Tier 1: Deterministic Validation (0 Tokens)

Run the repository spec-graph validator (PowerShell 7.4+, `#Requires -Version 7.4`):

```powershell
pwsh -NoProfile -File scripts/Test-SpecGraph.ps1 -ChangedSpecIds <id1>,<id2>
```

*(If `graph.json` needs re-compacting after valid edits, run once with `-WriteCompact`; writes only occur after validation passes. Strict offline Draft 2020-12 schema and format validation via PS 7.4+ bundled `JsonSchema.Net` with `RequireFormatValidation = $true` and offline `SchemaRegistry` is always active—zero external Python dependencies, and the legacy `-RequireExternalSchemaValidator` flag is deprecated and retained only as a no-op emitting a deprecation warning—do not pass it.)*

Tier 1 deterministically verifies:

1. **Draft 2020-12 Schema & Fixture Validation:** `.spec/graph.json` validates against `.spec/graph.schema.json` (flat string arrays, `schema_objects` bindings), every `.schema.json` validates strictly offline via PS 7.4+ `JsonSchema.Net` (`RequireFormatValidation = $true`, offline `SchemaRegistry`) against Draft 2020-12 rules and any sibling `*.valid.json` / `*.invalid.json` fixtures, and `shared/` nodes enforce 1:1 `.schema.json` unless marked `kind: "concept"`, `kind: "index"`, or `schema_exempt_reason`.
2. **Acyclic & Layered DAG:** No dependency cycles exist, `shared -> shared` links are acyclic, and no upward edges violate `Constitution -> Standards -> Features -> Architecture -> Shared`.
3. **Markdown Parity, Orphan Detection & Code-Anchored Contracts:** Spec Markdown `Logical ID`, `applies_to`, `depends_on`, and declared state/schema lists match `graph.json` bidirectionally; no unregistered `.spec/**/*.md` files exist; passing `-VerifyContracts` validates `schema_objects` bindings structurally against `src/` (SQL objects, public/protected C# members plus `.schema.json` <-> `csharp_dto` / `csharp_type` property alignment excluding `csharp_service`, C# interfaces, and PowerShell cmdlets).
4. **`defines_schema`, `owns_state`, `shared_writes`, `seed_only_tables` & `reads_state` Integrity:** No two specs collide on `defines_schema` or exclusive `owns_state`, intentional multi-writer tables opt into `shared_writes` (never colliding with `owns_state`), `seed_only_tables` tracks seed/migration-only tables separately from runtime ownership, and unowned `reads_state` keys are surfaced.
5. **Bounded Blast Radius, Index Leaves & State Neighbors:** Computes transitive `depended_on_by` hops (including `applies_to` reverse dependents when querying `-QuerySpecId standards/<id>`, stopping upward expansion at `architecture/*` unless `-ExpandArchitecture` / `-IncludeArchFanOut`, and stopping at `kind: "index"` / `expand_dependencies: false` leaves unless `-ExpandIndexes`), `ApplicableStandards`, `SharedCodePathSiblings`, and writer <-> reader (`owns_state` / `shared_writes` <-> `reads_state`) neighbors. Supports guarded `-SliceObjects` with `-ObjectNames` or `-ForPaths` for object-scoped slice projection (also returning `NodeInvariants` whenever sliced `shared/*.md` files are omitted from `ContextFiles`).

**Tier 1 Gate:** If validation exits non-zero, **STOP**. Fix all structural, schema, parity, cycle, layering, or `owns_state` errors before running Tier 2.

---

## Tier 2: Scoped LLM Semantic Review

### Context Loading Rule

Query the exact context manifest first via `-QuerySpecId <id>` (add `-IncludeStateNeighbors` only if state contracts changed, and `-SliceObjects` / `-ObjectNames` for object-scoped slices plus `NodeInvariants`), then load **ONLY**:
- The modified spec file(s).
- The Tier 1-flagged dependencies, `depended_on_by` dependents (or `StateNeighbors` when state contracts changed), `SharedCodePathSiblings`, and matching `applies_to` standards.

Do **NOT** load unrelated specs into context.

### Review Checklist

Evaluate the modified spec(s) against flagged neighbors for:

1. **Semantic Contradictions & Interactive Ambiguity Gate:**
   - Do any invariants, `Given-When-Then` behaviors, or `.schema.json` contracts in the modified spec contradict expectations in dependents or state neighbors?
   - Are shared concepts or data contracts still compatible across boundaries?
   - If a contradiction or unresolved design trade-off affects user intent, **PAUSE and clarify interactively with the user** (via targeted multiple-choice questions / `/grill-me`-style resolution) before updating `.spec/` or proceeding to Phase 3.
2. **State-File Violations:**
   - Specs MUST describe the current/target state only.
   - Flag and remove any changelogs, version histories, migration narratives, or "previously this did X" prose.
3. **RFC 2119 Clarity:**
   - Normative requirements MUST use unambiguous RFC 2119 keywords (`MUST`, `MUST NOT`, `SHOULD`, `SHOULD NOT`, `MAY`).
   - Acceptance criteria MUST be concrete and testable (`Given-When-Then`), with no vague qualifiers (e.g., "fast", "cleanly", "as appropriate") left undefined.

---

## Output Format

Report the review verdict clearly:

- **Tier 1 Result:** Pass / Fail (include blast radius by hop and state neighbors).
- **Tier 2 Result:** Pass / Fail.
- **Findings:** List any contradictions, state-file violations, or RFC 2119 ambiguities with exact spec IDs and line references.
- **Next Step:** Proceed to Phase 3 (`Plan 2`) if Pass; remediate and re-run `/spec-review` if Fail.
