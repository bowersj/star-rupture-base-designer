# Feature: Modular Game Catalog, Persistence & Free GitHub Pages Hosting

> **Logical ID:** `features/catalog-and-static-hosting` | Declarative end-state only.

## Overview

Ensures the application ships with a comprehensive, up-to-date StarRupture game-data catalog, supports effortless patch updates and base sharing via JSON import/export, persists work automatically in the browser, and deploys for free on GitHub Pages.

## Dependencies

- `architecture/system-architecture` — [../architecture/system-architecture.md](../architecture/system-architecture.md)
- `shared/game-catalog` — [../shared/game-catalog.md](../shared/game-catalog.md)
- `shared/base-design-document` — [../shared/base-design-document.md](../shared/base-design-document.md)

## Functional Requirements

- **REQ-1 (Comprehensive Bundled Catalog):** `src/data/catalog.json` MUST ship with:
  - Base Core Levels 1–8 (`1,000`, `2,500`, `4,000`, `6,000`, `10,000`, `25,000`, `60,000`, `100,000` cooling capacities)
  - All currently available StarRupture building categories and versions (`Ore Excavator v.1/v.2`, `Helium-3/Sulfur/Oil Extractors`, `Laser/Sonic Drills`, `Smelter v.1/v.2`, `Pyro Forge`, `Refinery`, `Compounder`, `Chemical Generator`, `Fabricator v.1/v.2`, `Assembler`, `Mega Press`, `Facturer`, `Basic Item Printer`, `Equipment Upgrade Station`, `Solar Generator v.1/v.2`, `Wind Turbine v.1/v.2`, `Storage Depot v.1/v.2`, `Orbital Cargo Launcher`, `Rail Modulator`, `Base Core Amplifier v.1/v.2`, `Defense Turret`, `Foundation Platform`)
  - All rail versions (`Rail v.1` 120/min, `Rail v.2` 240/min, `Rail v.3` 480/min, `Multirail 3`, `Multirail 5`)
  - Starter recipes covering core StarRupture production chains.
- **REQ-2 (Design Save/Load & Sample Presets):** The app MUST autosave the active `BaseDesignDocument` to `localStorage`, support exporting/importing `.json` base design files, and include at least one loadable sample multi-core base preset.
- **REQ-3 (Patch-Ready Catalog Override):** Users MUST be able to export the active `GameCatalog` JSON, import a modified catalog JSON (validated against `shared/game-catalog` rules), or reset to the bundled default catalog.
- **REQ-4 (Free GitHub Pages Deployment):** The repository MUST include a Vite static build configuration (`base: './'`) and a `.github/workflows/deploy-pages.yml` GitHub Actions workflow that builds and publishes `dist/` to GitHub Pages on pushes to `main`.

## Acceptance Criteria (`Given-When-Then`)

- **AC-1 (Design Round-Trip):** **Given** a multi-core base design exported to JSON, **When** re-imported into a clean session, **Then** all Base Cores, buildings, versions, recipes, and rails restore identically.
- **AC-2 (Invalid Import Rejection):** **Given** a malformed JSON file missing required fields, **When** imported as a design or catalog, **Then** the app rejects the import with a clear validation error message and leaves current state intact.
- **AC-3 (Static Build Portability):** **Given** `npm run build` completes, **When** `dist/index.html` is served from a subpath (e.g., `/star-rupture-base-designer/`), **Then** all scripts, styles, and catalog data load with zero 404 errors.

## Explicit Non-Goals

- Cloud account sync or server-side URL shorteners.
