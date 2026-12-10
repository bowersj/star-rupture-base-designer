# Feature: Production Flow Planner

> **Logical ID:** `features/production-flow-planner` | Declarative end-state only.

## Overview

Provides a dedicated, multi-target **Flow Planner** workspace alongside the 2D Base Map and Item Dependency Graph. Users select one or more desired output items with target `/min` throughputs, organize plans across auto-saved tabs, and inspect the complete upstream production flow, required workstations (with building counts, capacity `% used`, Power `MW`, and Heat totals), and raw/intermediate resource requirements.

## Dependencies

- `architecture/system-architecture` — [../architecture/system-architecture.md](../architecture/system-architecture.md)
- `shared/game-catalog` — [../shared/game-catalog.md](../shared/game-catalog.md)

## Functional Requirements

- **REQ-1 (Dedicated Flow Planner Workspace & Non-Destructive Access):** The application MUST expose a dedicated **Flow Planner** view from the main toolbar alongside the Base Map and Item Dependency Graph. Switching between views MUST preserve the active `BaseDesignDocument`, active floor, selection, and custom catalog state.
- **REQ-2 (Multi-Target Planning & Saved Tabs):** Users MUST be able to create, rename, duplicate, switch, and close multiple planner tabs. Each tab MUST support one or more target items with configurable `/min` throughput rates (defaulting to the selected item's primary recipe output rate, or `1/min` for uncrafted/raw items). All planner tabs MUST auto-persist in `localStorage` and remain resilient across page reloads and custom catalog switches.
- **REQ-3 (Pure Multi-Target Flow Calculation Engine):** A pure deterministic TypeScript module (`src/engine/flowPlannerEngine.ts`, zero React, DOM, or `localStorage` dependencies) MUST resolve all targets in a plan simultaneously into a unified production DAG down to terminal raw/base resources, merging shared intermediate and raw resource demands across diamond and multi-target paths while guarding against recipe cycles (`isCycle: true`). When a target item is also consumed as an intermediate by another target in the same plan, its total production node MUST supply the combined demand and clearly distinguish target sink demand from downstream consumption.
- **REQ-4 (Workstation Selection, Tier Scaling, Capacity Utilization & Power/Heat):** For every node with an active recipe, the engine MUST compute exact fractional building demand (`requiredPerMin / (recipeOutputPerMin * version.speedMultiplier)`), integer building count (`Math.ceil`), capacity utilization percentage (`0–100%`), power draw (`buildingCount * version.powerMW`), and heat load (`buildingCount * version.heatLoad`). Users MUST be able to override the recipe, workstation, and building version per item, and apply global tier presets (e.g., Standard `v.1` vs. Upgraded `v.2`).
- **REQ-5 (Interactive Flow Graph with Labeled Edges & Node Pinning):** In **Graph** mode, the Flow Planner MUST render an interactive pan/zoom layered flow diagram (flowing left-to-right from raw resources to target outputs) displaying labeled flow edges (`<item> <rate>/min`) and per-node cards showing item icon, total `/min` output, capacity utilization progress bar (`% used`), active workstation + version, integer building count badge (`×N`), and a **Pin** toggle that highlights the node's direct upstream and downstream connections while dimming unrelated nodes.
- **REQ-6 (Production Requirements Summary & Graph/Table Switcher):** The Flow Planner MUST provide a **Requirements Summary** displaying total required buildings, total Power (`MW`), total Heat load, per-workstation+version building counts, and grouped Raw / Intermediate / Target item `/min` rates, along with a **Graph | Table** view switcher so users can inspect every production step visually or in grouped tabular form.
- **REQ-7 (Plan JSON Export & Import):** Users MUST be able to export the active planner tab as a JSON file and import a previously exported plan JSON into a new tab without modifying the active 2D base design.
- **REQ-8 (Custom Catalog Reactivity & Bundled Offline Icons):** Every item and workstation rendered in the Flow Planner MUST display its bundled offline SVG icon (`GameIcons.tsx`, with category fallback for custom items) and immediately recalculate when a custom patched `GameCatalog` is loaded or reset.

## Acceptance Criteria (`Given-When-Then`)

- **AC-1 (Multi-Target Shared Intermediate Merging):** **Given** the bundled `GameCatalog`, **When** a plan requests `pump` at `6/min` and `valves` at `6/min`, **Then** shared upstream items (`titanium-housing`, `titanium-rod`, `titanium-bar`, `titanium-ore`) are merged into single production nodes whose `requiredPerMin` equals the exact sum of demands from both targets, and `valves` supplies both its direct target sink (`6/min`) and `pump` input demand (`6/min`).
- **AC-2 (Building Count, Capacity %, Power & Heat Scaling by Version):** **Given** an item requiring `45/min` produced by a recipe outputting `30/min` at `1×` (`v.1`) and `60/min` at `2×` (`v.2`), **When** resolved with `v.1`, **Then** the node reports `exactBuildings: 1.5`, `buildingCount: 2`, `capacityPercent: 75`, and `powerMW` / `heatLoad` equal to `2 × version.powerMW` / `2 × version.heatLoad`; **When** switched to `v.2`, **Then** it reports `exactBuildings: 0.75`, `buildingCount: 1`, `capacityPercent: 75`, with `v.2` power and heat totals.
- **AC-3 (Recipe & Workstation Override):** **Given** an item with multiple compatible workstations or recipes (e.g., `titanium-bar` in `smelter` vs `pyro-forge`, or a custom catalog with an alternate recipe), **When** the user overrides the workstation or recipe for that item, **Then** building counts, Power, Heat, and upstream input edges recalculate deterministically.
- **AC-4 (Cycle Guard on Custom Catalogs):** **Given** a custom catalog containing a recipe cycle (`A -> B -> A`), **When** `resolveProductionFlow` resolves a plan targeting `A`, **Then** it terminates cleanly without throwing or hanging and marks the cyclic edge with `isCycle: true`.
- **AC-5 (Multi-Tab Persistence & Plan Export/Import):** **Given** multiple saved planner tabs with distinct targets and overrides, **When** serialized via the planner storage helpers and reloaded (or exported to JSON and imported back), **Then** all tabs, targets, recipe/building/version overrides, and active tab selection round-trip without data loss, and invalid JSON is rejected cleanly.
- **AC-6 (Non-Destructive View Switching & Custom Catalog Reactivity):** **Given** an active 2D base design and Flow Planner tab, **When** switching between Base Map, Item Graph, and Flow Planner or importing a custom patched `GameCatalog`, **Then** the base design remains unmodified and the Flow Planner immediately reflects the active catalog.

## Explicit Non-Goals

- External resource / pre-existing supply offset nodes (deferred to a future iteration).
- Comparing required Flow Planner buildings against placed buildings on the 2D Base Map.
- Auto-generating or stamping 2D factory layouts onto the Base Map grid.
- Modeling in-game Corporation milestones or Orbital Cargo Launcher delivery timers outside `GameCatalog`.
