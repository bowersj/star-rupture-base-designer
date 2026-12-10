import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/catalog.json';
import {
  getDefaultTargetRate,
  resolveProductionFlow,
} from '../src/engine/flowPlannerEngine';
import {
  createDefaultFlowPlannerWorkspace,
  validateFlowPlanDocument,
} from '../src/storage/flowPlannerStorage';
import type { GameCatalog } from '../src/types/catalog';

const catalog = catalogJson as GameCatalog;

describe('flowPlannerEngine', () => {
  it('AC-1: merges shared intermediates and raw resources across multiple targets', () => {
    const result = resolveProductionFlow(catalog, {
      targets: [
        { itemId: 'turbines', targetPerMin: 10 },
        { itemId: 'valves', targetPerMin: 10 },
      ],
      tierPreset: 'standard',
      overrides: {},
    });

    const turbinesNode = result.nodes.find((n) => n.itemId === 'turbines');
    const valvesNode = result.nodes.find((n) => n.itemId === 'valves');
    const plateNode = result.nodes.find((n) => n.itemId === 'titanium-plate');
    const oreNode = result.nodes.find((n) => n.itemId === 'titanium-ore');

    expect(turbinesNode).toBeDefined();
    expect(turbinesNode?.isTarget).toBe(true);
    expect(turbinesNode?.targetPerMin).toBe(10);

    // valves is both a direct target (10/min) AND an upstream input to turbines
    expect(valvesNode).toBeDefined();
    expect(valvesNode?.isTarget).toBe(true);
    expect(valvesNode?.targetPerMin).toBe(10);
    expect(valvesNode?.downstreamPerMin).toBeGreaterThan(0);
    expect(valvesNode?.requiredPerMin).toBeCloseTo(
      (valvesNode?.targetPerMin ?? 0) + (valvesNode?.downstreamPerMin ?? 0),
      3
    );

    // Single merged nodes for shared intermediates & raw resources
    expect(result.nodes.filter((n) => n.itemId === 'titanium-plate')).toHaveLength(1);
    expect(result.nodes.filter((n) => n.itemId === 'titanium-ore')).toHaveLength(1);
    expect(plateNode?.requiredPerMin).toBeGreaterThan(0);
    expect(oreNode?.requiredPerMin).toBeGreaterThan(0);

    // Compare against resolving separately: combined titanium-ore must equal sum of separate runs
    const onlyTurbines = resolveProductionFlow(catalog, {
      targets: [{ itemId: 'turbines', targetPerMin: 10 }],
      tierPreset: 'standard',
      overrides: {},
    });
    const onlyValves = resolveProductionFlow(catalog, {
      targets: [{ itemId: 'valves', targetPerMin: 10 }],
      tierPreset: 'standard',
      overrides: {},
    });
    const expectedOre =
      (onlyTurbines.nodes.find((n) => n.itemId === 'titanium-ore')?.requiredPerMin ?? 0) +
      (onlyValves.nodes.find((n) => n.itemId === 'titanium-ore')?.requiredPerMin ?? 0);
    expect(oreNode?.requiredPerMin).toBeCloseTo(expectedOre, 2);
  });

  it('AC-2: computes exact building counts, capacity %, Power (MW), and Heat across v.1 and v.2 tiers', () => {
    const miniCatalog: GameCatalog = {
      ...catalog,
      buildings: [
        {
          id: 'test-smelter',
          name: 'Test Smelter',
          category: 'refining',
          footprint: { width: 2, height: 2 },
          versions: [
            {
              versionId: 'v1',
              label: 'v.1',
              heatLoad: 12,
              powerMW: 20,
              speedMultiplier: 1,
            },
            {
              versionId: 'v2',
              label: 'v.2',
              heatLoad: 22,
              powerMW: 36,
              speedMultiplier: 2,
            },
          ],
        },
      ],
      items: [
        { id: 'ore', name: 'Ore', category: 'raw' },
        { id: 'bar', name: 'Bar', category: 'refined' },
      ],
      recipes: [
        {
          id: 'smelt-bar',
          name: 'Smelt Bar',
          buildingIds: ['test-smelter'],
          inputs: [{ itemId: 'ore', perMinute: 30 }],
          outputs: [{ itemId: 'bar', perMinute: 30 }],
        },
      ],
    };

    const v1Res = resolveProductionFlow(miniCatalog, {
      targets: [{ itemId: 'bar', targetPerMin: 45 }],
      tierPreset: 'standard',
      overrides: {},
    });
    const barV1 = v1Res.nodes.find((n) => n.itemId === 'bar')!;
    expect(barV1.exactBuildings).toBe(1.5);
    expect(barV1.buildingCount).toBe(2);
    expect(barV1.capacityPercent).toBe(75);
    expect(barV1.powerMW).toBe(40);
    expect(barV1.heatLoad).toBe(24);
    expect(v1Res.totalBuildings).toBe(2);
    expect(v1Res.totalPowerMW).toBe(40);
    expect(v1Res.totalHeatLoad).toBe(24);

    const v2Res = resolveProductionFlow(miniCatalog, {
      targets: [{ itemId: 'bar', targetPerMin: 45 }],
      tierPreset: 'upgraded',
      overrides: {},
    });
    const barV2 = v2Res.nodes.find((n) => n.itemId === 'bar')!;
    expect(barV2.exactBuildings).toBe(0.75);
    expect(barV2.buildingCount).toBe(1);
    expect(barV2.capacityPercent).toBe(75);
    expect(barV2.powerMW).toBe(36);
    expect(barV2.heatLoad).toBe(22);
    expect(v2Res.totalBuildings).toBe(1);
    expect(v2Res.totalPowerMW).toBe(36);
    expect(v2Res.totalHeatLoad).toBe(22);
  });

  it('AC-3: applies per-item workstation and alternate recipe overrides deterministically', () => {
    const customCatalog: GameCatalog = {
      ...catalog,
      recipes: [
        ...catalog.recipes,
        {
          id: 'alt-titanium-plate',
          name: 'Alt Titanium Plate (High Speed)',
          buildingIds: ['fabricator'],
          inputs: [{ itemId: 'titanium-bar', perMinute: 60 }],
          outputs: [{ itemId: 'titanium-plate', perMinute: 60 }],
        },
      ],
    };

    const defaultRes = resolveProductionFlow(customCatalog, {
      targets: [{ itemId: 'titanium-plate', targetPerMin: 60 }],
      tierPreset: 'standard',
      overrides: {},
    });
    const altRes = resolveProductionFlow(customCatalog, {
      targets: [{ itemId: 'titanium-plate', targetPerMin: 60 }],
      tierPreset: 'standard',
      overrides: {
        'titanium-plate': { recipeId: 'alt-titanium-plate' },
        'titanium-bar': { buildingId: 'pyro-forge' },
      },
    });

    const defaultPlate = defaultRes.nodes.find((n) => n.itemId === 'titanium-plate')!;
    const altPlate = altRes.nodes.find((n) => n.itemId === 'titanium-plate')!;
    const altBar = altRes.nodes.find((n) => n.itemId === 'titanium-bar')!;

    expect(altPlate.recipe?.id).toBe('alt-titanium-plate');
    expect(altPlate.buildingCount).toBe(1);
    expect(altPlate.buildingCount).toBeLessThanOrEqual(defaultPlate.buildingCount);
    expect(altBar.building?.id).toBe('pyro-forge');
  });

  it('AC-4: guards against cyclic recipes in custom catalogs without hanging', () => {
    const cyclicCatalog: GameCatalog = {
      ...catalog,
      items: [
        { id: 'item-a', name: 'Item A', category: 'component' },
        { id: 'item-b', name: 'Item B', category: 'component' },
      ],
      recipes: [
        {
          id: 'make-a',
          name: 'Make A',
          buildingIds: ['fabricator'],
          inputs: [{ itemId: 'item-b', perMinute: 10 }],
          outputs: [{ itemId: 'item-a', perMinute: 10 }],
        },
        {
          id: 'make-b',
          name: 'Make B',
          buildingIds: ['fabricator'],
          inputs: [{ itemId: 'item-a', perMinute: 10 }],
          outputs: [{ itemId: 'item-b', perMinute: 10 }],
        },
      ],
    };

    const res = resolveProductionFlow(cyclicCatalog, {
      targets: [{ itemId: 'item-a', targetPerMin: 10 }],
      tierPreset: 'standard',
      overrides: {},
    });

    expect(res.hasCycles).toBe(true);
    expect(res.edges.some((e) => e.isCycle)).toBe(true);
  });

  it('AC-5: validates and round-trips flow plan documents cleanly and rejects malformed JSON', () => {
    const workspace = createDefaultFlowPlannerWorkspace(catalog);
    const plan = workspace.tabs[0];
    plan.overrides = { 'titanium-bar': { buildingId: 'smelter', versionId: 'v2' } };

    const validRes = validateFlowPlanDocument(JSON.parse(JSON.stringify(plan)));
    expect(validRes.ok).toBe(true);
    expect(validRes.data?.name).toBe(plan.name);
    expect(validRes.data?.targets).toEqual(plan.targets);
    expect(validRes.data?.overrides).toEqual(plan.overrides);

    expect(validateFlowPlanDocument(null).ok).toBe(false);
    expect(
      validateFlowPlanDocument({ schemaVersion: 1, name: 'Bad', targets: [{ itemId: 'x', targetPerMin: -5 }] }).ok
    ).toBe(false);
  });

  it('AC-6: reacts immediately to custom patched catalogs', () => {
    const patched: GameCatalog = {
      ...catalog,
      items: [
        ...catalog.items,
        { id: 'quantum-core', name: 'Quantum Core', category: 'advanced' },
      ],
      recipes: [
        ...catalog.recipes,
        {
          id: 'make-quantum-core',
          name: 'Make Quantum Core',
          buildingIds: ['mega-press'],
          inputs: [{ itemId: 'titanium-bar', perMinute: 20 }],
          outputs: [{ itemId: 'quantum-core', perMinute: 5 }],
        },
      ],
    };

    expect(getDefaultTargetRate(patched, 'quantum-core')).toBe(5);
    const res = resolveProductionFlow(patched, {
      targets: [{ itemId: 'quantum-core', targetPerMin: 15 }],
      tierPreset: 'standard',
      overrides: {},
    });
    const qNode = res.nodes.find((n) => n.itemId === 'quantum-core')!;
    const barNode = res.nodes.find((n) => n.itemId === 'titanium-bar')!;
    expect(qNode.buildingCount).toBe(3);
    expect(barNode.requiredPerMin).toBe(60);
  });
});
