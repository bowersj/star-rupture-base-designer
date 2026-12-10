# Feature: Production Numbers & Rail Speed Simulation

> **Logical ID:** `features/production-and-rail-simulation` | Declarative end-state only.

## Overview

Computes real-time factory production rates (items/min), net resource balances, power budgets, and rail throughput utilization so players can verify every production line and rail tier before building in-game.

## Dependencies

- `architecture/system-architecture` — [../architecture/system-architecture.md](../architecture/system-architecture.md)
- `shared/game-catalog` — [../shared/game-catalog.md](../shared/game-catalog.md)
- `shared/base-design-document` — [../shared/base-design-document.md](../shared/base-design-document.md)
- `shared/simulation-metrics` — [../shared/simulation-metrics.md](../shared/simulation-metrics.md)

## Functional Requirements

- **REQ-1 (Recipe Assignment & Version Scaling):** Every production/extraction building MUST support selecting any compatible recipe from `shared/game-catalog`. Effective input and output rates MUST equal `recipeRate.perMinute * buildingVersion.speedMultiplier`.
- **REQ-2 (Aggregate Base Production Balance):** The Production HUD MUST aggregate total `producedPerMin`, `consumedPerMin`, and `netPerMin` for every active item across all floors and Base Cores, highlighting net deficits (`netPerMin < 0`).
- **REQ-3 (Power Grid Summary):** The engine MUST sum positive power generation (`Solar Generator v.1/v.2`, `Wind Turbine v.1/v.2`, etc.) against total building power consumption and report `generatedMW`, `consumedMW`, and `netMW`.
- **REQ-4 (Rail Speed & Bottleneck Detection):** For every placed rail connection, the engine MUST determine `requiredItemsPerMin` (derived from `flowOverridePerMin` if set, otherwise from the source building's effective output rate for the rail's `itemId`, or the destination building's input demand if higher/applicable) and compare it against `maxCapacityPerMin = rail.speedPerMinute * rail.lanes`.
- **REQ-5 (Bottleneck Alerting):** Any rail where `requiredItemsPerMin > maxCapacityPerMin` MUST be marked `bottleneck`, rendered in red on the canvas with its `required / max` items/min badge, and surfaced in the Logistics panel with a suggested higher-tier rail upgrade.

## Acceptance Criteria (`Given-When-Then`)

- **AC-1 (Version Speed Scaling):** **Given** a recipe producing `30/min` Titanium Bars from `60/min` Titanium Ore, **When** assigned to a `Smelter v.2` (`speedMultiplier: 2.0`), **Then** the building outputs `60/min` Titanium Bars and consumes `120/min` Titanium Ore.
- **AC-2 (Rail Bottleneck Detection):** **Given** a `Rail v.1` (`120/min`) carrying `180/min` of Titanium Ore between buildings, **When** simulated, **Then** its utilization is `150%` and its status is `bottleneck`.
- **AC-3 (Multirail Capacity):** **Given** the same `180/min` flow upgraded to `Rail v.2` (`240/min`) or `Multirail 3` (`720/min`), **When** simulated, **Then** its status transitions to `ok`.
- **AC-4 (Net Deficit Highlighting):** **Given** extractors producing `120/min` Titanium Ore and smelters consuming `180/min` Titanium Ore, **When** simulated, **Then** `titanium-ore` reports `producedPerMin: 120`, `consumedPerMin: 180`, and `netPerMin: -60`.

## Explicit Non-Goals

- Discrete tick-by-tick drone dispatch animation or physical travel-time latency modeling.
