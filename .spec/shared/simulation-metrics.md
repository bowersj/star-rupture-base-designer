# Shared Package: Simulation Metrics Contract

> **Logical ID:** `shared/simulation-metrics` | **Terminal Leaf Rule:** Zero upward links | Declarative end-state only.

## Purpose

Defines the deterministic output contract produced by the pure simulation engine from a `BaseDesignDocument` and `GameCatalog`. Covers per-core thermal/heat telemetry, unshielded & overlapping building diagnostics, aggregate power balance, production rates (items/min), and rail throughput/bottleneck status.

- **Module / Package Path:** `src/engine/simulateBase.ts` & `src/types/simulation.ts`
- **Execution / Permission Context:** Pure synchronous TypeScript computation in the browser main thread.

## Contract / Sibling Schema

- **Sibling Schema:** [simulation-metrics.schema.json](./simulation-metrics.schema.json) (Draft 2020-12)
- **Fixtures:** [simulation-metrics.valid.json](./simulation-metrics.valid.json), [simulation-metrics.invalid.json](./simulation-metrics.invalid.json)
- **Acceptance Criteria:**
  - **REQ-1:** **Given** any `CoreThermalMetrics` entry, **When** `utilizationPercent` is computed as `(currentHeatLoad / effectiveMaxHeat) * 100`, **Then** `status` MUST be `"ok"` (`< 75`), `"warning"` (`>= 75` and `< 90`), `"critical"` (`>= 90` and `<= 100`), or `"overheated"` (`> 100`).
  - **REQ-2:** **Given** any `RailThroughputMetrics` entry, **When** `utilizationPercent` is computed as `(requiredItemsPerMin / maxCapacityPerMin) * 100`, **Then** `status` MUST be `"ok"` (`< 85`), `"near-limit"` (`>= 85` and `<= 100`), or `"bottleneck"` (`> 100`).
  - **REQ-3:** **Given** a building whose footprint center lies outside every Base Core's radius, **When** simulated, **Then** its ID MUST appear in `unshieldedBuildingIds`.

## Semantic Invariants

- **INV-1:** `effectiveMaxHeat` MUST equal `baseCoolingCapacity + amplifierCoolingBonus`.
- **INV-2:** A building whose center falls within the radius of `N > 1` Base Cores MUST contribute its `heatLoad` to all `N` cores and appear in each affected core's `overlappingBuildingIds`.
- **INV-3:** `power.netMW` MUST equal `power.generatedMW - power.consumedMW`.
- **INV-4:** For every item in `production.items`, `netPerMin` MUST equal `producedPerMin - consumedPerMin`.

## Consumption Protocol

Call `simulateBase(design, catalog)` whenever the base layout or active catalog changes; render the returned `SimulationMetrics` in the Thermal HUD, Production Summary, and Canvas Overlays.
