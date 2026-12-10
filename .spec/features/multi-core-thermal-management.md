# Feature: Multi-Core Thermal & Heat Management

> **Logical ID:** `features/multi-core-thermal-management` | Declarative end-state only.

## Overview

Allows players to place multiple Base Cores of any supported level (Levels 1–8), boost cooling capacity with Base Core Amplifiers (`v.1` / `v.2`), visualize coverage radii and overlap zones, and receive immediate visual and HUD warnings whenever any Base Core's heat load approaches or exceeds its level's maximum cooling capacity.

## Dependencies

- `architecture/system-architecture` — [../architecture/system-architecture.md](../architecture/system-architecture.md)
- `shared/game-catalog` — [../shared/game-catalog.md](../shared/game-catalog.md)
- `shared/base-design-document` — [../shared/base-design-document.md](../shared/base-design-document.md)
- `shared/simulation-metrics` — [../shared/simulation-metrics.md](../shared/simulation-metrics.md)

## Functional Requirements

- **REQ-1 (Multiple Base Cores):** Users MUST be able to place, rename, move, and delete multiple independent Base Cores anywhere on the grid.
- **REQ-2 (Selectable Base Core Levels):** Each Base Core MUST allow selecting any level defined in `shared/game-catalog` (Levels 1–8), immediately updating its `baseCoolingCapacity` (e.g., L1: 1,000 up to L8: 100,000) and spatial coverage `radius`.
- **REQ-3 (Base Core Amplifiers):** Placed thermal amplifier structures (`Base Core Amplifier v.1` +50 cooling, `v.2` +20 cooling) inside a Base Core's radius MUST add their `coolingBonus` to that core's `effectiveMaxHeat`.
- **REQ-4 (Overlap Heat Rule):** Any heat-generating building whose footprint center falls within the coverage radius of `N > 1` Base Cores MUST add its full `heatLoad` to all `N` cores and be flagged in `overlappingBuildingIds` so players can spot the StarRupture overlap trap.
- **REQ-5 (Unshielded Building Detection):** Any placed building whose center falls outside every Base Core's coverage radius MUST be flagged in `unshieldedBuildingIds` and highlighted on the canvas as unprotected against Fire Waves.
- **REQ-6 (Heat Threshold Warnings):** Each Base Core MUST compute `utilizationPercent = (currentHeatLoad / effectiveMaxHeat) * 100` and classify its status as:
  - `ok`: `< 75%`
  - `warning`: `>= 75%` and `< 90%` (amber warning badge & pulsing core ring)
  - `critical`: `>= 90%` and `<= 100%` (orange-red alert banner)
  - `overheated`: `> 100%` (red Fire Wave failure alert showing exact heat excess and suggested next Core Level or Amplifier count)

## Acceptance Criteria (`Given-When-Then`)

- **AC-1 (Multi-Core Independence):** **Given** two non-overlapping Base Cores (Core A at Level 1 with 1,000 cap, Core B at Level 2 with 2,500 cap), **When** buildings totaling 800 heat are placed inside Core A and 1,000 heat inside Core B, **Then** Core A reports `80%` (`warning`) and Core B reports `40%` (`ok`).
- **AC-2 (Core Level Upgrade):** **Given** a Level 1 Base Core at `950 / 1,000` (`critical`), **When** the user upgrades that core to Level 2 (`2,500` cap), **Then** its utilization drops to `38%` (`ok`) and its coverage radius expands on the canvas.
- **AC-3 (Amplifier Bonus):** **Given** a Level 1 Base Core (`1,000` cap) with two `Base Core Amplifier v.1` (`+50` each) placed inside its radius, **When** simulated, **Then** `effectiveMaxHeat` equals `1,100`.
- **AC-4 (Overlap Penalty):** **Given** two overlapping Base Cores and a `Smelter v.2` (`220` heat) placed inside both radii, **When** simulated, **Then** both cores include `220` in `currentHeatLoad` and list the smelter ID in `overlappingBuildingIds`.
- **AC-5 (Overheat Alert):** **Given** a Base Core whose `currentHeatLoad` exceeds `effectiveMaxHeat`, **When** rendered in the Thermal HUD, **Then** the core displays an `overheated` status banner showing the exact heat deficit and recommended remediation.

## Explicit Non-Goals

- Modeling real-time Fire Wave countdown timers or transient post-Rupture cooldown curves.
