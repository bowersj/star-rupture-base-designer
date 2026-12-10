# Shared Package: Base Design Document Contract

> **Logical ID:** `shared/base-design-document` | **Terminal Leaf Rule:** Zero upward links | Declarative end-state only.

## Purpose

Defines the portable JSON document contract representing a complete StarRupture base layout. Used for `localStorage` autosave, undo/redo snapshots, and JSON import/export sharing.

- **Module / Package Path:** `src/types/design.ts` & `src/storage/designStorage.ts`
- **Execution / Permission Context:** Client-side browser storage and downloadable `.json` files.

## Contract / Sibling Schema

- **Sibling Schema:** [base-design-document.schema.json](./base-design-document.schema.json) (Draft 2020-12)
- **Fixtures:** [base-design-document.valid.json](./base-design-document.valid.json), [base-design-document.invalid.json](./base-design-document.invalid.json)
- **Acceptance Criteria:**
  - **REQ-1:** **Given** a base design JSON document, **When** validated against `base-design-document.schema.json`, **Then** it MUST include `schemaVersion`, `name`, `gridSize` (`width`, `height`), `baseCores`, `buildings`, and `rails`.
  - **REQ-2:** **Given** any placed Base Core, **When** validated, **Then** `level` MUST be an integer `>= 1`, and coordinates (`x`, `y`, `floor`) MUST be integers (`floor >= 0`).
  - **REQ-3:** **Given** any placed building, **When** validated, **Then** `rotation` MUST be one of `0`, `90`, `180`, `270`, and `buildingId` + `versionId` MUST be non-empty strings.
  - **REQ-4:** **Given** any placed rail connection, **When** validated, **Then** `railId`, `fromBuildingId`, and `toBuildingId` MUST be non-empty strings, and `flowOverridePerMin` (if specified) MUST be `>= 0`.

## Semantic Invariants

- **INV-1:** All entity IDs (`baseCores[].id`, `buildings[].id`, `rails[].id`) MUST be unique within their respective arrays.
- **INV-2:** Two buildings on the same `floor` MUST NOT overlap in grid footprint cells.
- **INV-3:** Every rail's `fromBuildingId` and `toBuildingId` MUST reference distinct existing placed building IDs (`fromBuildingId !== toBuildingId`).

## Consumption Protocol

Serialize and deserialize `BaseDesignDocument` objects via JSON, validating imported files against `base-design-document.schema.json` before replacing active workspace state.
