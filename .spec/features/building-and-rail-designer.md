# Feature: 2D Spatial Building & Rail Designer

> **Logical ID:** `features/building-and-rail-designer` | Declarative end-state only.

## Overview

Provides the interactive 2D top-down grid canvas for designing complete StarRupture bases across multiple vertical floors, supporting all available buildings, all building versions, and all rail versions with live visual overlays.

## Dependencies

- `architecture/system-architecture` — [../architecture/system-architecture.md](../architecture/system-architecture.md)
- `shared/game-catalog` — [../shared/game-catalog.md](../shared/game-catalog.md)
- `shared/base-design-document` — [../shared/base-design-document.md](../shared/base-design-document.md)

## Functional Requirements

- **REQ-1 (Interactive 2D Grid Canvas):** The canvas MUST support smooth pan, zoom, snap-to-grid placement, footprint ghost previews, selection, deletion, and 90-degree building rotation (`0`, `90`, `180`, `270`).
- **REQ-2 (Multi-Floor Support):** Users MUST be able to switch between vertical floors (`Floor 0`, `Floor 1`, `Floor 2`, etc.), with lower-floor ghost silhouettes optionally visible and collision detection scoped per floor.
- **REQ-3 (All Buildings & All Versions):** The build palette MUST organize all catalog buildings by category (Extraction, Refining, Manufacturing, Power, Storage, Logistics, Thermal, Defense, Structural) and allow selecting any building version (`v.1`, `v.2`, etc.) both before placement and via in-place upgrade/downgrade in the Inspector.
- **REQ-4 (All Rail Versions):** Users MUST be able to connect buildings with any catalog rail version (`Rail v.1`, `Rail v.2`, `Rail v.3`, `Multirail 3`, `Multirail 5`) with optional waypoints, and upgrade/downgrade an existing rail's version in place.
- **REQ-5 (Collision Prevention):** The designer MUST prevent placing two buildings on overlapping grid cells on the same floor and show clear visual invalid-placement feedback.
- **REQ-6 (Toggleable Overlays):** Users MUST be able to toggle overlays for: (a) Base Core radius rings & overlap zones, (b) thermal heat load coloring, and (c) rail speed/utilization labels.
- **REQ-7 (Workstation Crafted-Item Selection):** For any placed production or extraction workstation with compatible recipes, users MUST be able to select which item it crafts via: (a) a visual **Crafted Item** picker in the Inspector showing each compatible output item's icon, name, scaled `/min` output rate, and required inputs (plus an **Idle** option and a **View in Item Graph** shortcut), and (b) a **Craft Item** quick-picker inside the building's right-click canvas context menu.
- **REQ-8 (Workstation & Crafted-Item Visual Recognition):** Bundled offline SVG icons with zero external network requests MUST appear consistently across: (a) the **Base Layout** (`GridCanvas`), including all placed buildings (`1x1` and multi-tile), Base Core markers, and mini crafted-item icon badges on active production/extraction workstations (`>= 2x2`); (b) **Popups** (`GridCanvas`), including Core/Building/Rail hover tooltips (with input/output and carried item icons) and right-click context menu headers; and (c) **Side Panels**, including Build Palette, Inspector (building header, Crafted Item picker, input/output rate breakdown, Rail carried item & endpoints), Thermal Core HUD, and Production Balance table.

## Acceptance Criteria (`Given-When-Then`)

- **AC-1 (Place & Upgrade Building Version):** **Given** a `Smelter v.1` placed at `(10, 10)` on Floor 0, **When** the user selects it and switches its version to `Smelter v.2` in the Inspector, **Then** its `versionId` updates in place without changing its coordinates, and heat/power/production metrics recalculate immediately.
- **AC-2 (Same-Floor Collision Rejection):** **Given** a `2x2` building occupying `(10, 10)` to `(11, 11)` on Floor 0, **When** the user attempts to place another building overlapping `(11, 11)` on Floor 0, **Then** placement is blocked; placing it on Floor 1 succeeds.
- **AC-3 (Rail Version Upgrade):** **Given** a `Rail v.1` (`120/min`) connecting two buildings, **When** the user upgrades it to `Rail v.2` (`240/min`) or `Multirail 3` (`720/min` aggregate), **Then** the rail updates in place and its capacity recalculates immediately.
- **AC-4 (Workstation Crafted-Item Selection & Recalculation):** **Given** a placed `Fabricator v.2` (`speedMultiplier: 2.0`), **When** the user selects `Wolfram Wire` in the Workstation Crafted-Item picker (or right-click context menu), **Then** `placedBuilding.recipeId` updates to `fab-wolfram-wire`, the canvas tile displays the `Wolfram Wire` badge, and production simulation immediately recalculates (`80/min` Wolfram Wire output, `40/min` Wolfram Bar input).
- **AC-5 (Bundled Offline Icons):** **Given** any bundled building ID or item ID in `src/data/catalog.json`, **When** rendered by the icon component, **Then** a unique bundled SVG icon renders with zero external network requests, and unknown IDs from custom patched catalogs fall back cleanly to a category icon.

## Explicit Non-Goals

- Freeform off-grid placement or full 3D WebGL camera orbiting.
