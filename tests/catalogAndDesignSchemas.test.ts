import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/catalog.json';
import { createEmptyDesign, createSampleMultiCoreDesign } from '../src/data/sampleBase';
import {
  validateDesignDocument,
  validateGameCatalog,
} from '../src/storage/designStorage';
import type { GameCatalog } from '../src/types/catalog';

const catalog = catalogJson as GameCatalog;

describe('shared/game-catalog & shared/base-design-document contracts', () => {
  it('validates the bundled StarRupture catalog and enforces INV-1..INV-4', () => {
    const res = validateGameCatalog(catalog);
    expect(res.ok).toBe(true);

    // Base Core Levels 1..8 strictly increasing with non-decreasing cooling
    expect(catalog.baseCoreLevels.length).toBe(8);
    for (let i = 1; i < catalog.baseCoreLevels.length; i++) {
      expect(catalog.baseCoreLevels[i].level).toBeGreaterThan(
        catalog.baseCoreLevels[i - 1].level
      );
      expect(catalog.baseCoreLevels[i].coolingCapacity).toBeGreaterThanOrEqual(
        catalog.baseCoreLevels[i - 1].coolingCapacity
      );
    }

    // Unique building, rail, item, recipe IDs
    const buildingIds = new Set(catalog.buildings.map((b) => b.id));
    expect(buildingIds.size).toBe(catalog.buildings.length);

    const itemIds = new Set(catalog.items.map((i) => i.id));
    expect(itemIds.size).toBe(catalog.items.length);

    // Every recipe references valid buildings and items (INV-2)
    for (const r of catalog.recipes) {
      for (const bid of r.buildingIds) {
        expect(buildingIds.has(bid)).toBe(true);
      }
      for (const inp of r.inputs) {
        expect(itemIds.has(inp.itemId)).toBe(true);
      }
      for (const out of r.outputs) {
        expect(itemIds.has(out.itemId)).toBe(true);
      }
    }

    // Includes all rail versions including Multirail 3 & 5
    const railIds = catalog.rails.map((r) => r.id);
    expect(railIds).toContain('rail-v1');
    expect(railIds).toContain('rail-v2');
    expect(railIds).toContain('rail-v3');
    expect(railIds).toContain('multirail-3');
    expect(railIds).toContain('multirail-5');

    // Includes single-version 4-Way Rail Connector and Circular Rail Connector
    const fourWay = catalog.buildings.find((b) => b.id === 'rail-connector-4way');
    expect(fourWay?.versions.length).toBe(1);
    expect(fourWay?.versions[0].inputPorts).toBe(4);
    expect(fourWay?.versions[0].outputPorts).toBe(4);

    const circle = catalog.buildings.find((b) => b.id === 'rail-connector-circle');
    expect(circle?.versions.length).toBe(1);
  });

  it('validates both the empty and sample multi-core base presets', () => {
    expect(validateDesignDocument(createEmptyDesign()).ok).toBe(true);
    const sample = createSampleMultiCoreDesign();
    expect(validateDesignDocument(sample).ok).toBe(true);
    expect(sample.baseCores.length).toBeGreaterThanOrEqual(2);
  });

  it('rejects malformed catalog and design imports', () => {
    expect(validateGameCatalog({ catalogVersion: '1.0' }).ok).toBe(false);
    expect(
      validateDesignDocument({
        schemaVersion: 0,
        name: '',
        gridSize: { width: 2, height: 2 },
        baseCores: [],
        buildings: [],
        rails: [],
      }).ok
    ).toBe(false);
  });
});
