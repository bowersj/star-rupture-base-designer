import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/catalog.json';
import { simulateBase } from '../src/engine/simulateBase';
import { getSuggestedRailUpgrade } from '../src/engine/railEngine';
import type { GameCatalog } from '../src/types/catalog';
import type { BaseDesignDocument } from '../src/types/design';

const catalog = catalogJson as GameCatalog;

describe('features/production-and-rail-simulation', () => {
  it('AC-1 & AC-4: scales recipe rates by building version speedMultiplier and computes net item balance', () => {
    const design: BaseDesignDocument = {
      schemaVersion: 1,
      name: 'Production Balance Test',
      gridSize: { width: 64, height: 48 },
      baseCores: [{ id: 'c1', label: 'Main', level: 2, x: 20, y: 20, floor: 0 }],
      buildings: [
        // Ore Excavator v1 (1x): +120/m titanium-ore
        { id: 'e1', buildingId: 'ore-excavator', versionId: 'v1', x: 14, y: 18, floor: 0, rotation: 0, recipeId: 'mine-titanium' },
        // Smelter v2 (2x): -120/m titanium-ore, +120/m titanium-bar
        { id: 's1', buildingId: 'smelter', versionId: 'v2', x: 18, y: 18, floor: 0, rotation: 0, recipeId: 'smelt-titanium-bar' },
        // Smelter v1 (1x): -60/m titanium-ore, +60/m titanium-bar (causes -60/m ore deficit)
        { id: 's2', buildingId: 'smelter', versionId: 'v1', x: 22, y: 18, floor: 0, rotation: 0, recipeId: 'smelt-titanium-bar' },
        // Wind Turbine v2: +180 MW
        { id: 'w1', buildingId: 'wind-turbine', versionId: 'v2', x: 26, y: 18, floor: 0, rotation: 0 },
      ],
      rails: [],
    };

    const metrics = simulateBase(design, catalog);
    const ore = metrics.production.items.find((i) => i.itemId === 'titanium-ore')!;
    const bar = metrics.production.items.find((i) => i.itemId === 'titanium-bar')!;

    expect(ore.producedPerMin).toBe(120);
    expect(ore.consumedPerMin).toBe(180);
    expect(ore.netPerMin).toBe(-60);
    expect(bar.producedPerMin).toBe(180);
    expect(bar.netPerMin).toBe(180);

    // Power: +2000 generated (Wind Turbine v2) vs (5 + 10 + 5 = 20) consumed -> +1980 MW net
    expect(metrics.power.generatedMW).toBe(2000);
    expect(metrics.power.consumedMW).toBe(20);
    expect(metrics.power.netMW).toBe(1980);
  });

  it('AC-2 & AC-3: detects rail bottlenecks and clears them when upgraded to Rail v.2 or Multirail', () => {
    const design: BaseDesignDocument = {
      schemaVersion: 1,
      name: 'Rail Speed Test',
      gridSize: { width: 64, height: 48 },
      baseCores: [{ id: 'c1', label: 'Main', level: 2, x: 20, y: 20, floor: 0 }],
      buildings: [
        // Ore Excavator v2 (2x): outputs 240/m titanium-ore
        { id: 'e1', buildingId: 'ore-excavator', versionId: 'v2', x: 14, y: 18, floor: 0, rotation: 0, recipeId: 'mine-titanium' },
        { id: 's1', buildingId: 'smelter', versionId: 'v2', x: 20, y: 18, floor: 0, rotation: 0, recipeId: 'smelt-titanium-bar' },
      ],
      rails: [
        { id: 'r1', railId: 'rail-v1', fromBuildingId: 'e1', toBuildingId: 's1', itemId: 'titanium-ore', floor: 0 },
      ],
    };

    const m1 = simulateBase(design, catalog);
    expect(m1.rails[0].requiredItemsPerMin).toBe(240);
    expect(m1.rails[0].maxCapacityPerMin).toBe(120);
    expect(m1.rails[0].utilizationPercent).toBe(200);
    expect(m1.rails[0].status).toBe('bottleneck');

    const suggested = getSuggestedRailUpgrade(m1.rails[0], catalog);
    expect(suggested?.id).toBe('rail-v2');

    // Upgrade to Multirail 3 (720/m) -> ok
    const upgraded: BaseDesignDocument = {
      ...design,
      rails: [{ ...design.rails[0], railId: 'multirail-3' }],
    };
    const m2 = simulateBase(upgraded, catalog);
    expect(m2.rails[0].maxCapacityPerMin).toBe(720);
    expect(m2.rails[0].status).toBe('ok');
  });
});
