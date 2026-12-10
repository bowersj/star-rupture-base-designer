# StarRupture Base Designer — Architecture & Data Guide

## 4-Layer Client-Side Architecture

StarRupture Base Designer runs 100% in the browser with zero backend services so it can be hosted statically on GitHub Pages:

1. **Data Catalog Layer (`src/data/catalog.json`, `src/types/catalog.ts`)**
   - Versioned JSON catalog containing Base Core Levels 1–8, all buildings & versions, all rail versions, items, and production recipes.
   - Exportable and overridable in-app via JSON import to keep up with Early Access balance patches.
2. **Pure Simulation Engine (`src/engine/`)**
   - `thermalEngine.ts`: Computes Euclidean center-to-center Base Core coverage, adds Base Core Amplifier cooling bonuses (`effectiveMaxHeat = baseCoolingCapacity + amplifierCoolingBonus`), double-counts buildings inside overlapping core radii, flags unshielded buildings, and classifies thermal status (`ok`, `warning`, `critical`, `overheated`).
   - `productionEngine.ts`: Multiplies assigned recipe rates by each building version's `speedMultiplier`, aggregates net item production/consumption per minute, and computes net power (`MW`).
   - `railEngine.ts`: Compares required item flow against `rail.speedPerMinute * rail.lanes` and flags `near-limit` (`>=85%`) and `bottleneck` (`>100%`) rails with upgrade recommendations.
   - `dependencyEngine.ts`: Recursively resolves any catalog item down to terminal raw/base resources with scaled `/min` rates, builds the full-catalog relationship graph (`buildFullItemRelationshipGraph`) with upstream/downstream lineage traversal (`getItemLineage`), computes per-recipe/per-station/per-version production rates (`getItemProductionDetails`), handles diamond-path aggregation and cycle detection, and provides catalog item search/filtering (query, category, craftability, and producing workstation).
   - `flowPlannerEngine.ts`: Multi-target production flow resolver (`resolveProductionFlow`) that merges shared intermediate and raw demands across multiple target items/min, computes integer workstation counts, capacity utilization (`% used`), Power (`MW`), and Heat totals across building tiers (`v.1` / `v.2`), supports per-item recipe/workstation/version overrides, and guards against recipe cycles.
   - `simulateBase.ts`: Deterministic top-level orchestrator.
3. **Interactive 2D Canvas & HUD (`src/components/`)**
   - SVG-based 2D spatial grid with pan, zoom, snap-to-grid ghost previews, multi-floor switching (`F0`–`F3`), core radius rings, thermal heat map mode, rail speed badges, workstation/crafted-item icon badges, and right-click **Craft Item** quick-picker.
   - Item Dependency Graph explorer (`DependencyGraphView.tsx`): Full-catalog searchable/filterable item browser (including workstation filter), **Single Item** and **All Items (Full Web)** interactive pan/zoom layered dependency graphs with upstream/downstream lineage highlighting, floating **Item Details Hover Popup** (showing all producing recipes, inputs, and per-station/per-version `/min` rates), target `/min` rate scaling, aggregated raw resource breakdown, alternate recipe selector, and downstream "Used In" navigation.
   - Production Flow Planner (`FlowPlannerView.tsx`): Dedicated multi-target throughput planner accessible from the main toolbar (`P`) with auto-saved tabs, searchable target picker, global `v.1 Standard` / `v.2 Upgraded` tier presets, interactive pan/zoom flow graph (labeled flow edges, capacity `% used` bars, inline recipe/workstation/tier overrides, and node pinning), grouped **Table** view, collapsible **Requirements Summary** (total buildings, Power MW, Heat load, workstation breakdown, and raw resources), and Plan JSON export/import.
   - Bundled Offline Game Icon System (`GameIcons.tsx`): Recognizable offline SVG icons for all 146 StarRupture items (across Raw, Fluid, Refined, Component, Advanced, Consumable, and Equipment categories) and 30 workstations (+ Base Core) used consistently across the Base Layout (`1×1` and multi-tile buildings + Base Cores), Hover Tooltips & Context Menus, Build Palette, Inspector, Thermal Core HUD, Production Balance table, Item Dependency Graph, and Production Flow Planner.
4. **Persistence & CI/CD (`src/storage/designStorage.ts`, `src/storage/flowPlannerStorage.ts`, `.github/workflows/deploy-pages.yml`)**
   - Validates imported design, catalog, and flow plan JSON documents, autosaves base designs, custom catalogs, and Flow Planner tabs to `localStorage`, and deploys `dist/` via GitHub Actions to GitHub Pages.
