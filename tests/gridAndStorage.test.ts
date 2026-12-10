import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/catalog.json';
import { createSampleMultiCoreDesign } from '../src/data/sampleBase';
import { getPerimeterAnchor, getRotatedFootprint, hasBuildingCollision } from '../src/engine/gridGeometry';
import { validateDesignDocument } from '../src/storage/designStorage';
import type { GameCatalog } from '../src/types/catalog';
import type { PlacedBuilding } from '../src/types/design';

const catalog = catalogJson as GameCatalog;
const buildingMap = new Map(catalog.buildings.map((b) => [b.id, b]));

describe('features/building-and-rail-designer & catalog-and-static-hosting', () => {
  it('AC-2: blocks same-floor building collisions while allowing multi-floor stacking', () => {
    const existing: PlacedBuilding[] = [
      { id: 'b1', buildingId: 'smelter', versionId: 'v1', x: 10, y: 10, floor: 0, rotation: 0 },
    ];

    // Overlapping on floor 0 -> true
    expect(
      hasBuildingCollision({ x: 11, y: 11, width: 2, height: 2 }, 0, existing, buildingMap)
    ).toBe(true);

    // Same coordinates on floor 1 -> false (multi-floor allowed)
    expect(
      hasBuildingCollision({ x: 11, y: 11, width: 2, height: 2 }, 1, existing, buildingMap)
    ).toBe(false);
  });

  it('AC-1: preserves full multi-core design across JSON export/import round-trip', () => {
    const sample = createSampleMultiCoreDesign();
    const serialized = JSON.stringify(sample);
    const parsed = JSON.parse(serialized);
    const result = validateDesignDocument(parsed);

    expect(result.ok).toBe(true);
    expect(result.data).toEqual(sample);
  });

  it('resolves per-version footprints and 90-degree rotation accurately', () => {
    const solar = buildingMap.get('solar-generator')!;
    expect(getRotatedFootprint(solar, 0, 'v1')).toEqual({ width: 2, height: 2 });
    expect(getRotatedFootprint(solar, 0, 'v2')).toEqual({ width: 3, height: 3 });

    const smelter = buildingMap.get('smelter')!;
    expect(getRotatedFootprint(smelter, 0, 'v1')).toEqual({ width: 4, height: 3 });
    expect(getRotatedFootprint(smelter, 90, 'v1')).toEqual({ width: 3, height: 4 });
  });

  it('supports negative coordinates on the infinite grid and keeps sample base collision-free', () => {
    const sample = createSampleMultiCoreDesign();
    // Sample base uses negative coordinates on the infinite grid
    expect(sample.baseCores.some((c) => c.x < 0)).toBe(true);

    // Zero same-floor building collisions in the demo layout
    for (const b of sample.buildings) {
      const def = buildingMap.get(b.buildingId)!;
      const fp = getRotatedFootprint(def, b.rotation, b.versionId);
      expect(
        hasBuildingCollision(
          { x: b.x, y: b.y, width: fp.width, height: fp.height },
          b.floor,
          sample.buildings,
          buildingMap,
          b.id
        )
      ).toBe(false);
    }
  });

  it('clips rail endpoints cleanly to rectangular and circular building perimeter edges', () => {
    const rectEdge = getPerimeterAnchor({ x: 0, y: 0, width: 6, height: 6 }, { x: 20, y: 3 });
    expect(rectEdge.x).toBeCloseTo(6);
    expect(rectEdge.y).toBeCloseTo(3);

    const circleEdge = getPerimeterAnchor(
      { x: 10, y: 10, width: 2, height: 2 },
      { x: 11, y: 20 },
      true
    );
    expect(circleEdge.x).toBeCloseTo(11);
    expect(circleEdge.y).toBeCloseTo(12);
  });
});
