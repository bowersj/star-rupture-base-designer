# Architecture: StarRupture Base Designer System Architecture

> **Logical ID:** `architecture/system-architecture` | Declarative end-state only.

## Architectural Overview

StarRupture Base Designer is a 100% client-side Single-Page Application (SPA) built with **React 18+**, **TypeScript**, and **Vite**, compiled to static HTML/CSS/JS assets for free hosting on **GitHub Pages**.

## Dependencies

- `shared/game-catalog` — [../shared/game-catalog.md](../shared/game-catalog.md)
- `shared/base-design-document` — [../shared/base-design-document.md](../shared/base-design-document.md)
- `shared/simulation-metrics` — [../shared/simulation-metrics.md](../shared/simulation-metrics.md)

## Component Boundaries (4-Layer Client Stack)

1. **Data Catalog Layer (`src/data/`, `src/types/catalog.ts`)**
   - Bundles the versioned StarRupture `GameCatalog` (`src/data/catalog.json`) conforming to `shared/game-catalog`.
   - Provides client-side validation for user-imported catalog JSON patch files and fallback reset to the bundled catalog.
2. **Pure Simulation Engine (`src/engine/`)**
   - Pure TypeScript functions consuming `(BaseDesignDocument, GameCatalog)` and returning `SimulationMetrics` conforming to `shared/simulation-metrics`.
   - Sub-modules:
     - `thermalEngine.ts`: Spatial core-radius coverage, multi-core overlap heat load, Base Core Amplifier bonuses, unshielded detection, and heat warning classification.
     - `productionEngine.ts`: Recipe throughput scaling by building version `speedMultiplier`, aggregate item balance, and power net calculation.
     - `railEngine.ts`: Required item flow estimation along rail connections vs. rail version capacity (`speedPerMinute * lanes`) and bottleneck detection.
     - `dependencyEngine.ts`: Pure recursive item crafting dependency DAG resolution down to raw resources, full-catalog relationship graph construction (`buildFullItemRelationshipGraph`) with upstream/downstream lineage traversal, rate scaling, diamond-path aggregation, cycle detection, and catalog item search/filtering (by query, category, craftability, and workstation).
     - `flowPlannerEngine.ts`: Pure multi-target production flow planner resolving one or more target items and `/min` throughputs into a merged production DAG with workstation/version scaling, integer building counts, capacity utilization (`% used`), aggregate Power (`MW`) and Heat totals, and cycle detection.
     - `simulateBase.ts`: Top-level deterministic orchestrator combining thermal, production, and rail engines.
3. **Interactive Canvas & UI Layer (`src/components/`, `src/state/`)**
   - 2D interactive grid canvas (pan, zoom, snap-to-grid, multi-floor layer switcher, placement preview, building rotation, rail drawing).
   - Toggleable visual overlays: Base Core coverage rings, thermal status colors, overlap indicators, and rail utilization badges.
   - Docked side panels: Building/Core/Rail Palette, Selected Entity Inspector (level/version/recipe switcher), Thermal Core HUD, and Production & Rail Bottleneck Summary.
   - Item Dependency Graph explorer: Full-catalog searchable/filterable item browser (including workstation filter), Single-Item and All-Items (Full Web) interactive pan/zoom layered dependency graphs, aggregated raw resource totals, and downstream "Used In" navigation.
   - Production Flow Planner (`FlowPlannerView.tsx`): Dedicated multi-target throughput planner with auto-saved tabs, interactive pan/zoom flow graph (labeled flow edges, capacity `% used` bars, node pinning), grouped Table view, per-item recipe/workstation/version overrides, and aggregated Building/Power/Heat requirements summary.
   - Bundled Offline Game Icon System (`GameIcons.tsx`): Recognizable offline SVG artwork for all StarRupture items, workstations, Base Cores, and rails used consistently across the palette, 2D canvas, inspector, production HUD, dependency graph, and flow planner.
4. **Persistence & Static Deployment Layer (`src/storage/`, `.github/workflows/deploy-pages.yml`)**
   - Automatic `localStorage` persistence of the active `BaseDesignDocument`, saved Flow Planner tabs, and custom catalog overrides.
   - JSON download/upload for sharing complete base designs.
   - GitHub Actions workflow compiling `dist/` via Vite and publishing to GitHub Pages.

## Non-Negotiable Constraints

- **ARCH-1:** Zero server runtime; the entire `dist/` output MUST function from static file hosting (GitHub Pages).
- **ARCH-2:** Spatial geometry MUST use deterministic grid coordinates (`x`, `y`, `floor`) with Euclidean center-to-center distance for circular Base Core radius checks.
- **ARCH-3:** Simulation recalculation MUST execute synchronously in under 16ms for bases up to 500 buildings and 20 Base Cores so canvas interactions stay at 60 FPS.
