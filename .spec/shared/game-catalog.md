# Shared Package: Game Catalog Contract

> **Logical ID:** `shared/game-catalog` | **Terminal Leaf Rule:** Zero upward links | Declarative end-state only.

## Purpose

Defines the canonical, versioned StarRupture game-data catalog contract consumed by the designer UI and simulation engine. Covers Base Core levels (Levels 1–8), all building definitions and versions (`v.1`, `v.2`, etc., including Base Core Amplifiers), all rail versions (`Rail v.1`–`v.3`, `Multirail 3`, `Multirail 5`), items, and production recipes.

- **Module / Package Path:** `src/data/catalog.json` & `src/types/catalog.ts`
- **Execution / Permission Context:** Static bundled JSON + optional user-imported JSON override validated client-side.

## Contract / Sibling Schema

- **Sibling Schema:** [game-catalog.schema.json](./game-catalog.schema.json) (Draft 2020-12)
- **Fixtures:** [game-catalog.valid.json](./game-catalog.valid.json), [game-catalog.invalid.json](./game-catalog.invalid.json)
- **Acceptance Criteria:**
  - **REQ-1:** **Given** a game catalog JSON payload, **When** validated against `game-catalog.schema.json`, **Then** it MUST define `catalogVersion`, `gameVersion`, at least one `baseCoreLevels` entry, at least one `buildings` entry with at least one `versions` entry, at least one `rails` entry, `items`, and `recipes`.
  - **REQ-2:** **Given** any `baseCoreLevels` entry, **When** validated, **Then** `level` MUST be an integer `>= 1`, `coolingCapacity` MUST be `> 0`, and `radius` MUST be `> 0`.
  - **REQ-3:** **Given** any building version, **When** validated, **Then** `heatLoad` MUST be `>= 0`, `coolingBonus` (for amplifiers/cooling structures) MUST be `>= 0`, `speedMultiplier` MUST be `> 0`, and `footprint` (`width`, `height`, either on the building or optionally overridden on a specific version) MUST have integer dimensions `>= 1`.
  - **REQ-4:** **Given** any rail definition, **When** validated, **Then** `speedPerMinute` MUST be `> 0` and `lanes` MUST be an integer `>= 1`.

## Semantic Invariants

- **INV-1:** Every `building.id`, `rail.id`, `item.id`, and `recipe.id` MUST be unique within its collection, and every `versionId` MUST be unique within its parent building.
- **INV-2:** Every `recipe.buildingIds[]` entry MUST reference a valid `building.id`, and every recipe input/output `itemId` MUST reference a valid `item.id`.
- **INV-3:** `baseCoreLevels` MUST have strictly increasing `level` numbers and non-decreasing `coolingCapacity`.
- **INV-4:** Effective rail corridor capacity equals `speedPerMinute * lanes` (e.g., `Rail v.1` = 120 × 1, `Rail v.2` = 240 × 1, `Rail v.3` = 480 × 1, `Multirail 3` = per-lane speed × 3, `Multirail 5` = per-lane speed × 5).

## Consumption Protocol

Import the bundled catalog from `src/data/catalog.json` or parse a user-supplied JSON file, validate against `game-catalog.schema.json`, and pass the typed `GameCatalog` object into simulation and UI selectors.
