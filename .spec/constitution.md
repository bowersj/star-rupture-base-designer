# Repository Constitution

> **Logical ID:** `constitution` (must match `.spec/graph.json`)

This file is the root authority and discovery entry point for repository-owned specifications in `.spec/`.

## Purpose

- Define the repository purpose, architectural boundaries, and non-negotiable invariants
- Establish the 5-layer specification hierarchy and folder intent
- Define reference direction, graph dependency tracking, and ownership rules

## Specification Discovery

1. Start with `.spec/constitution.md` before consulting deeper specifications.
2. Consult `.spec/graph.json` to resolve dependencies (`depends_on`, `owns_state`, `reads_state`) for any target spec ID.
3. Treat `.spec/` as the authoritative source of truth for repository intent and contracts.
4. Use `.ai/` for agent execution guidance only after repository specifications are clear.

## Folder Intent (5-Layer Core Stack)

`.spec/` uses a strict 5-layer specification stack:

1. **`.spec/constitution.md`** — Root governance, authority hierarchy, and repository invariants.
2. **`.spec/standards/`** — Cross-cutting implementation, quality, security, and testing standards (scoped via `applies_to` glob frontmatter).
3. **`.spec/features/`** — Feature-level orchestration, requirements, data/API boundaries, and `Given-When-Then` acceptance criteria.
4. **`.spec/architecture/`** — System topology, component boundaries, technology stack constraints, and cross-cutting technical interfaces.
5. **`.spec/shared/`** — Terminal leaf contracts: reusable shared packages, concepts, state machines, and 1:1 Draft 2020-12 JSON Schemas (`<name>.schema.json`).

Supporting metadata in `.spec/`:

- **`.spec/graph.json`** — Canonical dependency, code-binding, and state-ownership graph across `.spec/` nodes.
- **`.spec/graph.schema.json`** — Draft 2020-12 JSON Schema validating `.spec/graph.json` node shape, flat string arrays, and `schema_objects` bindings.
- **`.spec/templates/`** — Reusable specification templates for authoring new specs.

## Authority Hierarchy

Authority determines which repository artifact wins when guidance conflicts:

1. Human decisions and direct repository-owner instructions
2. `.spec/constitution.md`
3. `.spec/standards/`
4. `.spec/features/`
5. `.spec/architecture/`
6. `.spec/shared/`
7. `.ai/` execution guidance and implementation artifacts

Interpretation:

- Higher layers constrain lower layers.
- Lower layers MUST NOT override higher-layer decisions.
- Implementation and tests MUST conform to `.spec/` contracts.

## Reference Rules

Reference direction is strictly downward to prevent circular dependencies and spec drift:

- **`.spec/constitution.md`** defines repository-wide rules and folder intent; it does not link to individual specs.
- **`.spec/standards/`** may reference `.spec/architecture/` or `.spec/shared/` when enforcing technical standards.
- **`.spec/features/`** may link downward to `.spec/architecture/` and `.spec/shared/`. **No feature-to-feature contracts are permitted**; shared behavior must be extracted to `.spec/shared/`.
- **`.spec/architecture/`** may only link downward to `.spec/shared/`. It MUST NOT link upward to `.spec/features/`.
- **`.spec/shared/`** is a terminal leaf with **zero upward links** to `constitution.md`, `standards/`, `features/`, or `architecture/`. Lateral links between `shared/` specs are permitted only when explicitly acyclic in `.spec/graph.json`.

## Dependency Graph & Logical IDs (`.spec/graph.json`)

- `.spec/graph.json` is the canonical compact machine-readable index of specification relationships and MUST validate against `.spec/graph.schema.json` (Draft 2020-12 schema enforcing canonical node properties, flat string arrays, and `schema_objects` bindings).
- Logical IDs use canonical slash format matching folder paths: `standards/<slug>`, `features/<slug>`, `architecture/<slug>`, `shared/<slug>` (plus optional `constitution`).
- Each spec node declares downward `depends_on` edges, plus `defines_schema` (for DDL/schema definitions), exclusive `owns_state` vs. opt-in multi-writer `shared_writes` (never colliding with `owns_state`), `reads_state`, `seed_only_tables` (tables populated solely by seed/migration scripts, excluded from runtime `owns_state` collision checks), `applies_to` (`standards/`), `code_paths`, and `schema_objects` (binding logical SQL tables/views/procedures, C# DTOs/services/interfaces via `csharp_dto`/`csharp_service`/`csharp_type`/`csharp_interface`, or PowerShell cmdlets via `ps_cmdlet` to authoritative `src/` artifact paths).
- **Code-Anchored Contracts (No Hand-Duplicated Static DDL/DTOs):** When a SQL table, view, procedure, or DTO signature is bound via `schema_objects` to its authoritative file in `src/`, Markdown specs MUST NOT hand-duplicate static SQL DDL or DTO signature blocks; express behavioral constraints via `REQ-*` / `INV-*` and `Given-When-Then`, and run `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1 -VerifyContracts` (PowerShell 7.4+) to execute Tier 1 structural checks against `src/` (including SQL objects, public/protected C# members, `.schema.json` <-> `csharp_dto` / `csharp_type` property alignment while excluding `csharp_service`, C# interfaces, and PowerShell cmdlets).
- Reverse edges (`depended_on_by`, including `applies_to` reverse dependents when querying `-QuerySpecId standards/<id>`) are **computed dynamically** by `scripts/Test-SpecGraph.ps1` (PowerShell 7.4+) and MUST NOT be manually authored or persisted in `graph.json`.
- **Index Leaves & Bounded Traversal:** Nodes marked `kind: "index"` or `expand_dependencies: false` act as bounded index leaves (stopping transitive `depends_on` expansion unless `-ExpandIndexes` is requested). Downward `feature -> architecture` dependencies load `architecture/*.md` at 1 hop only without transitively expanding `architecture -> shared/*` siblings, and upward blast-radius traversal stops at `architecture/*` consumers without fanning into unrelated features/standards (unless `-ExpandArchitecture` or `-IncludeArchFanOut` is requested). `feature -> shared` dependencies expand across acyclic `shared -> shared` links.
- **Scoped Queries & Slice Projection:** Agents MUST query scoped context via `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1 -QuerySpecId <id>` / `-ForPaths <paths>` rather than reading raw `graph.json`. Use `-SliceObjects` with `-ObjectNames` or `-ForPaths` for object-scoped slice projection (unscoped `-SliceObjects` is guarded beyond `10` candidate objects; sliced projections also return `NodeInvariants`—top-level `## Rules & Schema Boundaries` / `INV-*` rules—whenever sliced `shared/*.md` files are omitted from `ContextFiles`), `-IncludeStateNeighbors` when persisted state contracts change, and `-IncludeArchFanOut` when auditing architectural fan-out.
- Prose specifications reference contracts by their **logical ID** (matching `.spec/graph.json` keys) rather than brittle ad-hoc prose descriptions.

## State-File Principle

- `.spec/` files represent the **declarative current or target end-state only**.
- **No changelogs, no historical prose, and no "was changed from X to Y" narratives** belong in `.spec/`.
- Temporal deltas (proposals, bug reports, migration steps, and task history) belong in GitHub Issues and PRs, never inside `.spec/` files.

## Ownership Rule

- **If an artifact still matters without AI tooling, it belongs in `.spec/`** (or `Docs/` for user-facing documentation).
- `.ai/` is strictly for AI-agent execution workflows, personas, and prompt/skill guidance.
