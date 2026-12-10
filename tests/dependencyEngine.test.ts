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
  it('AC-1a: resolves reinforced-housing down to all terminal raw resources with exact rates', () => {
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
        'titanium-housing',
        'wolfram-steel-ingot',
        'wolfram-plate',
        'goethite-lattice',
        'titanoferrite-ingot',
        'goethite-ingot',
        'titanium-beam',
        'titanium-sheet',
        'titanium-bar',
        'wolfram-bar',
        'titanium-ore',
        'wolfram-ore',
        'goethite-ore',
      ])
    );

    const rawMap = new Map(res.rawResources.map((r) => [r.itemId, r.requiredPerMin]));
    expect(rawMap.get('titanium-ore')).toBeCloseTo(110 / 3, 2);
    expect(rawMap.get('wolfram-ore')).toBeCloseTo(70, 2);
    expect(rawMap.get('goethite-ore')).toBeCloseTo(100, 2);
    expect(rawMap.size).toBe(3);
  });

  it('AC-1b: aggregates diamond dependencies accurately for turbines at 10/min', () => {
    const res = resolveItemDependencies(catalog, 'turbines', {
      targetRatePerMin: 10,
    });

    const nodeMap = new Map(res.nodes.map((n) => [n.itemId, n]));
    expect(nodeMap.get('impeller')?.requiredPerMin).toBeCloseTo(10, 2);
    expect(nodeMap.get('stator')?.requiredPerMin).toBeCloseTo(10, 2);
    expect(nodeMap.get('rotor')?.requiredPerMin).toBeCloseTo(30, 2); // 20 direct + 10 via impeller->stabilizer->rotor
    expect(nodeMap.get('sulfuric-acid')?.requiredPerMin).toBeCloseTo(20, 2);
    expect(nodeMap.get('titanium-ore')?.requiredPerMin).toBeGreaterThan(100);
    expect(nodeMap.get('wolfram-ore')?.requiredPerMin).toBeGreaterThan(50);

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
        'titanoferrite-ingot',
        'wolfram-steel-ingot',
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
      expect.arrayContaining(['synthetic-silicon', 'inductor'])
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
        'titanium-rod',
        'titanium-sheet',
        'titanium-beam',
        'titanium-housing',
        'valves',
        'turbines',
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
    expect(rate!.outputsPerMin).toEqual([{ itemId: 'wolfram-wire', perMinute: 60 }]);
    expect(rate!.inputsPerMin).toEqual([{ itemId: 'wolfram-bar', perMinute: 30 }]);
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
    expect(smeltRec.outputPerMin).toBe(60);
    expect(smeltRec.stations.map((s) => s.buildingId)).toEqual([
      'smelter',
      'pyro-forge',
    ]);
    expect(smeltRec.stations[0].versions.map((v) => v.ratePerMin)).toEqual([
      60, 120,
    ]);
    expect(smeltRec.stations[1].versions.map((v) => v.ratePerMin)).toEqual([
      60, 120,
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
    const latticeDetails = getItemProductionDetails(catalog, 'goethite-lattice');
    expect(latticeDetails!.recipes.length).toBeGreaterThanOrEqual(2);
  });

  it('pins verified StarRupture recipe ratios across Smelter, Fabricator, Furnace, Mega Press, Compounder, and Assembler', () => {
    const byId = new Map(catalog.recipes.map((r) => [r.id, r]));

    // Smelter: 60 Ore -> 60 Bar/Block
    expect(byId.get('smelt-titanium-bar')?.outputs[0].perMinute).toBe(60);
    expect(byId.get('smelt-wolfram-bar')?.outputs[0].perMinute).toBe(60);
    expect(byId.get('smelt-calcium-block')?.outputs[0].perMinute).toBe(60);

    // Fabricator: Basic Building Material uses Ores; Wolfram Plate 30->60; Wolfram Wire 15->30; Beam 40->60
    expect(byId.get('fab-basic-building-material')?.inputs).toEqual([
      { itemId: 'titanium-ore', perMinute: 30 },
      { itemId: 'wolfram-ore', perMinute: 30 },
    ]);
    expect(byId.get('fab-wolfram-plate')?.inputs[0].perMinute).toBe(30);
    expect(byId.get('fab-wolfram-wire')?.inputs[0].perMinute).toBe(15);
    expect(byId.get('fab-wolfram-wire')?.outputs[0].perMinute).toBe(30);
    expect(byId.get('fab-titanium-beam')?.inputs[0].perMinute).toBe(40);

    // Furnace: Hardening Agent, Inductor, Electronics
    expect(byId.get('compound-hardening-agent')?.buildingIds).toEqual(['furnace']);
    expect(byId.get('compound-hardening-agent')?.inputs).toEqual([
      { itemId: 'sulfuric-acid', perMinute: 75 },
      { itemId: 'synthetic-silicon', perMinute: 15 },
      { itemId: 'applicator', perMinute: 15 },
    ]);
    expect(byId.get('furnace-inductor')?.outputs[0].perMinute).toBe(30);
    expect(byId.get('assemble-electronics')?.buildingIds).toEqual(['furnace']);
    expect(byId.get('assemble-electronics')?.outputs[0].perMinute).toBe(12);

    // Mega Press: Batteries (30 Inductor + 15 Electronics + 15 Acid -> 15), Pump (18 Acid), EM Coil (90 Wolfram Plate)
    expect(byId.get('assemble-batteries')?.inputs).toEqual([
      { itemId: 'inductor', perMinute: 30 },
      { itemId: 'electronics', perMinute: 15 },
      { itemId: 'sulfuric-acid', perMinute: 15 },
    ]);
    expect(byId.get('press-pump')?.inputs.find((i) => i.itemId === 'sulfuric-acid')?.perMinute).toBe(18);
    expect(byId.get('press-electromagnetic-coil')?.inputs.find((i) => i.itemId === 'wolfram-plate')?.perMinute).toBe(90);

    // Compounder: Liquid Helium (20/m), Lens (7.5/m), Ion Injector (50/20/10 -> 5)
    expect(byId.get('compound-liquid-helium')?.outputs[0].perMinute).toBe(20);
    expect(byId.get('compound-lens')?.outputs[0].perMinute).toBe(7.5);
    expect(byId.get('compound-ion-injector')?.inputs).toEqual([
      { itemId: 'applicator', perMinute: 50 },
      { itemId: 'electromagnet', perMinute: 20 },
      { itemId: 'pressure-tank', perMinute: 10 },
    ]);
  });
});
