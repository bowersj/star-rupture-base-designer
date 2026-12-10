import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/catalog.json';
import {
  KNOWN_BUILDING_ICON_IDS,
  KNOWN_ITEM_ICON_IDS,
} from '../src/components/GameIcons';
import {
  buildFullItemRelationshipGraph,
  filterCatalogItems,
  getDownstreamUsage,
  getItemLineage,
  getItemProductionDetails,
  resolveItemDependencies,
} from '../src/engine/dependencyEngine';
import { simulateBase } from '../src/engine/simulateBase';
import type { GameCatalog } from '../src/types/catalog';
import type { BaseDesignDocument } from '../src/types/design';

const catalog = catalogJson as GameCatalog;

describe('dependencyEngine (features/item-dependency-graph)', () => {
  it('AC-1a: resolves reinforced-housing down to all terminal raw/fluid resources with exact rates', () => {
    const res = resolveItemDependencies(catalog, 'reinforced-housing', {
      targetRatePerMin: 10,
    });

    expect(res.targetItemId).toBe('reinforced-housing');
    expect(res.targetRatePerMin).toBe(10);
    expect(res.hasCycles).toBe(false);

    const nodeIds = res.nodes.map((n) => n.itemId);
    expect(nodeIds).toEqual(
      expect.arrayContaining([
        'reinforced-housing',
        'ubertitanium',
        'titanium-bar',
        'hardening-agent',
        'ceramics',
        'calcium-block',
        'titanium-ore',
        'crude-oil',
        'sulfur',
        'calcium-ore',
        'helium-3',
      ])
    );

    const rawMap = new Map(res.rawResources.map((r) => [r.itemId, r.requiredPerMin]));
    expect(rawMap.get('titanium-ore')).toBe(120);
    expect(rawMap.get('crude-oil')).toBe(60);
    expect(rawMap.get('sulfur')).toBe(30);
    expect(rawMap.get('calcium-ore')).toBe(60);
    expect(rawMap.get('helium-3')).toBe(30);
    expect(rawMap.size).toBe(5);
  });

  it('AC-1b: aggregates diamond dependencies accurately for turbines at 10/min', () => {
    // turbines (10/m) = titanium-plate (40/m) + valves (15/m)
    // valves (15/m) = titanium-plate (20/m) + ceramics (20/m)
    // Total titanium-plate = 60/m -> titanium-bar = 90/m -> titanium-ore = 180/m
    // ceramics (20/m) -> calcium-block (80/3) -> calcium-ore (40/m) + helium-3 (20/m)
    const res = resolveItemDependencies(catalog, 'turbines', {
      targetRatePerMin: 10,
    });

    const nodeMap = new Map(res.nodes.map((n) => [n.itemId, n]));
    expect(nodeMap.get('titanium-plate')?.requiredPerMin).toBe(60);
    expect(nodeMap.get('titanium-bar')?.requiredPerMin).toBe(90);
    expect(nodeMap.get('titanium-ore')?.requiredPerMin).toBe(180);

    const rawMap = new Map(res.rawResources.map((r) => [r.itemId, r.requiredPerMin]));
    expect(rawMap.get('titanium-ore')).toBe(180);
    expect(rawMap.get('calcium-ore')).toBe(40);
    expect(rawMap.get('helium-3')).toBe(20);
    expect(rawMap.size).toBe(3);

    // Every non-cycle edge must flow from a deeper node to a shallower node
    for (const edge of res.edges) {
      const fromNode = nodeMap.get(edge.fromItemId);
      const toNode = nodeMap.get(edge.toItemId);
      expect(fromNode).toBeDefined();
      expect(toNode).toBeDefined();
      expect(fromNode!.depth).toBeGreaterThan(toNode!.depth);
    }
  });

  it('AC-2: handles raw extracted items and uncraftable items as single terminal nodes', () => {
    const oreRes = resolveItemDependencies(catalog, 'titanium-ore');
    expect(oreRes.nodes).toHaveLength(1);
    expect(oreRes.edges).toHaveLength(0);
    expect(oreRes.nodes[0].isRaw).toBe(true);
    expect(oreRes.nodes[0].recipe?.id).toBe('mine-titanium');
    expect(oreRes.rawResources).toHaveLength(1);
    expect(oreRes.rawResources[0].requiredPerMin).toBe(120);

    const meteorRes = resolveItemDependencies(catalog, 'meteor-heart', {
      targetRatePerMin: 5,
    });
    expect(meteorRes.nodes).toHaveLength(1);
    expect(meteorRes.edges).toHaveLength(0);
    expect(meteorRes.nodes[0].isRaw).toBe(true);
    expect(meteorRes.nodes[0].recipe).toBeNull();
    expect(meteorRes.rawResources).toHaveLength(1);
    expect(meteorRes.rawResources[0].requiredPerMin).toBe(5);
  });

  it('AC-3: composes search query, category filter, and craftableOnly cleanly', () => {
    const titanComponents = filterCatalogItems(catalog, {
      query: 'titan',
      category: 'component',
    });
    expect(titanComponents.every((i) => i.category === 'component')).toBe(true);
    expect(titanComponents.map((i) => i.id)).toEqual(
      expect.arrayContaining([
        'titanium-plate',
        'titanium-rod',
        'titanium-sheet',
        'titanium-beam',
        'titanium-housing',
      ])
    );

    // Matches building name
    const pyroItems = filterCatalogItems(catalog, { query: 'pyro forge' });
    expect(pyroItems.map((i) => i.id)).toEqual(
      expect.arrayContaining([
        'titanium-bar',
        'wolfram-bar',
        'ceramics',
        'ubertitanium',
      ])
    );

    // Craftable only excludes items with no crafting inputs
    const craftable = filterCatalogItems(catalog, { craftableOnly: true });
    expect(craftable.every((i) => i.category !== 'raw')).toBe(true);

    // Clearing filters restores all catalog items
    const allItems = filterCatalogItems(catalog, { query: '', category: 'all' });
    expect(allItems).toHaveLength(catalog.items.length);
  });

  it('AC-4: terminates safely and flags cyclic edges on custom catalogs with cycles', () => {
    const cyclicCatalog: GameCatalog = {
      ...catalog,
      items: [
        { id: 'alpha', name: 'Alpha', category: 'component' },
        { id: 'beta', name: 'Beta', category: 'component' },
      ],
      recipes: [
        {
          id: 'make-alpha',
          name: 'Make Alpha',
          buildingIds: ['assembler'],
          inputs: [{ itemId: 'beta', perMinute: 10 }],
          outputs: [{ itemId: 'alpha', perMinute: 10 }],
        },
        {
          id: 'make-beta',
          name: 'Make Beta',
          buildingIds: ['assembler'],
          inputs: [{ itemId: 'alpha', perMinute: 10 }],
          outputs: [{ itemId: 'beta', perMinute: 10 }],
        },
      ],
    };

    const res = resolveItemDependencies(cyclicCatalog, 'alpha', {
      targetRatePerMin: 10,
    });
    expect(res.hasCycles).toBe(true);
    expect(res.edges.some((e) => e.isCycle)).toBe(true);
  });

  it('AC-5: reacts to patched catalogs and supports alternate recipe overrides', () => {
    const patchedCatalog: GameCatalog = {
      ...catalog,
      items: [
        ...catalog.items,
        { id: 'quantum-core', name: 'Quantum Core', category: 'advanced' },
      ],
      recipes: [
        ...catalog.recipes,
        {
          id: 'alt-titanium-plate',
          name: 'Direct Cast Titanium Plate',
          buildingIds: ['pyro-forge'],
          inputs: [{ itemId: 'titanium-ore', perMinute: 50 }],
          outputs: [{ itemId: 'titanium-plate', perMinute: 25 }],
        },
        {
          id: 'build-quantum-core',
          name: 'Build Quantum Core',
          buildingIds: ['facturer'],
          inputs: [
            { itemId: 'accumulators', perMinute: 10 },
            { itemId: 'ignitium', perMinute: 5 },
          ],
          outputs: [{ itemId: 'quantum-core', perMinute: 5 }],
        },
      ],
    };

    const qRes = resolveItemDependencies(patchedCatalog, 'quantum-core');
    expect(qRes.rawResources.some((r) => r.itemId === 'ignitium')).toBe(true);

    // Override titanium-plate to use the alternate direct-cast recipe
    const altPlate = resolveItemDependencies(patchedCatalog, 'titanium-plate', {
      targetRatePerMin: 25,
      recipeOverrides: { 'titanium-plate': 'alt-titanium-plate' },
    });
    expect(altPlate.nodes.map((n) => n.itemId)).toEqual(
      expect.arrayContaining(['titanium-plate', 'titanium-ore'])
    );
    expect(altPlate.nodes.some((n) => n.itemId === 'titanium-bar')).toBe(false);
    expect(altPlate.rawResources[0].requiredPerMin).toBe(50);
  });

  it('resolves downstream usage ("Used In") for intermediate items', () => {
    const usages = getDownstreamUsage(catalog, 'ceramics');
    expect(usages.map((u) => u.itemId)).toEqual(
      expect.arrayContaining(['valves', 'reinforced-housing'])
    );
  });

  it('AC-6: builds full catalog relationship graph with topological tiers and accurate lineage', () => {
    const full = buildFullItemRelationshipGraph(catalog);
    expect(full.nodes).toHaveLength(catalog.items.length);
    expect(full.hasCycles).toBe(false);

    const nodeMap = new Map(full.nodes.map((n) => [n.itemId, n]));
    for (const edge of full.edges) {
      const from = nodeMap.get(edge.fromItemId)!;
      const to = nodeMap.get(edge.toItemId)!;
      expect(from.tier).toBeLessThan(to.tier);
    }

    const lineage = getItemLineage(full, 'titanium-bar');
    expect(Array.from(lineage.ancestors)).toEqual(['titanium-ore']);
    expect(Array.from(lineage.descendants)).toEqual(
      expect.arrayContaining([
        'titanium-plate',
        'valves',
        'turbines',
        'ubertitanium',
        'reinforced-housing',
      ])
    );
  });

  it('AC-7: filters catalog items by producing workstation (buildingId)', () => {
    const smelterItems = filterCatalogItems(catalog, { buildingId: 'smelter' });
    expect(smelterItems.map((i) => i.id).sort()).toEqual([
      'calcium-block',
      'titanium-bar',
      'wolfram-bar',
    ]);
  });

  it('AC-4 (building-and-rail-designer): recalculates production when switching crafted item on Fabricator v.2', () => {
    const design: BaseDesignDocument = {
      schemaVersion: 1,
      name: 'Workstation Test',
      gridSize: { width: 64, height: 64 },
      activeFloor: 0,
      baseCores: [{ id: 'c1', label: 'Core 1', level: 1, x: 0, y: 0, floor: 0 }],
      buildings: [
        {
          id: 'fab1',
          buildingId: 'fabricator',
          versionId: 'v2',
          x: 2,
          y: 2,
          floor: 0,
          rotation: 0,
          recipeId: 'fab-wolfram-wire',
        },
      ],
      rails: [],
    };

    const metrics = simulateBase(design, catalog);
    const rate = metrics.production.buildingRates.find(
      (r) => r.placedBuildingId === 'fab1'
    );
    expect(rate).toBeDefined();
    expect(rate!.outputsPerMin).toEqual([{ itemId: 'wolfram-wire', perMinute: 80 }]);
    expect(rate!.inputsPerMin).toEqual([{ itemId: 'wolfram-bar', perMinute: 40 }]);
  });

  it('AC-5 (building-and-rail-designer): covers every bundled item and building ID with offline SVG icons', () => {
    const itemIconSet = new Set<string>(KNOWN_ITEM_ICON_IDS);
    for (const item of catalog.items) {
      expect(itemIconSet.has(item.id)).toBe(true);
    }

    const buildingIconSet = new Set<string>(KNOWN_BUILDING_ICON_IDS);
    for (const building of catalog.buildings) {
      expect(buildingIconSet.has(building.id)).toBe(true);
    }
  });

  it('AC-8: returns all producing recipes and per-station/per-version rates via getItemProductionDetails', () => {
    const barDetails = getItemProductionDetails(catalog, 'titanium-bar');
    expect(barDetails).not.toBeNull();
    expect(barDetails!.recipes).toHaveLength(1);
    const smeltRec = barDetails!.recipes[0];
    expect(smeltRec.outputPerMin).toBe(30);
    expect(smeltRec.stations.map((s) => s.buildingId)).toEqual([
      'smelter',
      'pyro-forge',
    ]);
    expect(smeltRec.stations[0].versions.map((v) => v.ratePerMin)).toEqual([
      30, 60,
    ]);
    expect(smeltRec.stations[1].versions.map((v) => v.ratePerMin)).toEqual([
      30, 60,
    ]);

    // Multiple recipes for the same item on a custom catalog
    const multiRecipeCatalog: GameCatalog = {
      ...catalog,
      recipes: [
        ...catalog.recipes,
        {
          id: 'alt-plate',
          name: 'Direct Cast Titanium Plate',
          buildingIds: ['pyro-forge'],
          inputs: [{ itemId: 'titanium-ore', perMinute: 50 }],
          outputs: [{ itemId: 'titanium-plate', perMinute: 25 }],
        },
      ],
    };
    const plateDetails = getItemProductionDetails(
      multiRecipeCatalog,
      'titanium-plate'
    );
    expect(plateDetails!.recipes).toHaveLength(2);
    expect(plateDetails!.recipes[1].stations[0].versions.map((v) => v.ratePerMin)).toEqual([
      25, 50,
    ]);

    // Uncraftable item returns empty recipes array
    const meteorDetails = getItemProductionDetails(catalog, 'meteor-heart');
    expect(meteorDetails!.recipes).toHaveLength(0);
  });

  it('validates expanded catalog integrity, acyclicity, and deep endgame dependency chains', () => {
    const itemIds = new Set(catalog.items.map((i) => i.id));
    const buildingIds = new Set(catalog.buildings.map((b) => b.id));

    expect(catalog.items.length).toBeGreaterThanOrEqual(145);
    expect(catalog.buildings.length).toBeGreaterThanOrEqual(30);

    for (const recipe of catalog.recipes) {
      expect(recipe.buildingIds.length).toBeGreaterThan(0);
      for (const bId of recipe.buildingIds) {
        expect(buildingIds.has(bId)).toBe(true);
      }
      for (const inp of recipe.inputs) {
        expect(itemIds.has(inp.itemId)).toBe(true);
        expect(inp.perMinute).toBeGreaterThan(0);
      }
      for (const out of recipe.outputs) {
        expect(itemIds.has(out.itemId)).toBe(true);
        expect(out.perMinute).toBeGreaterThan(0);
      }
    }

    const full = buildFullItemRelationshipGraph(catalog);
    expect(full.hasCycles).toBe(false);

    for (const endgameId of [
      'condenser',
      'laser-emitter',
      'ion-injector',
      'scanner',
      'antimatter-generator',
      'goethite-lattice',
      'quartz-building-material',
      'mar-9-phantom',
    ]) {
      const res = resolveItemDependencies(catalog, endgameId);
      expect(res.hasCycles).toBe(false);
      expect(res.rawResources.length).toBeGreaterThan(0);
      expect(res.nodes.length).toBeGreaterThan(5);
    }

    // Verify Food Station consumables & equipment categories
    const consumables = filterCatalogItems(catalog, { category: 'consumable' });
    expect(consumables.length).toBeGreaterThanOrEqual(35);
    const equipment = filterCatalogItems(catalog, { category: 'equipment' });
    expect(equipment.length).toBeGreaterThanOrEqual(10);
    const foodStationItems = filterCatalogItems(catalog, {
      buildingId: 'food-station',
    });
    expect(foodStationItems.length).toBeGreaterThanOrEqual(30);

    const regen = resolveItemDependencies(catalog, 'regen-capsules');
    expect(regen.rawResources.map((r) => r.itemId)).toEqual(
      expect.arrayContaining(['star-tears', 'oxallop'])
    );

    // Verify alternate recipes are surfaced by getItemProductionDetails
    const turbineDetails = getItemProductionDetails(catalog, 'turbines');
    expect(turbineDetails!.recipes.length).toBeGreaterThanOrEqual(2);
  });
});
