import type {
  BuildingDefinition,
  GameCatalog,
  ItemCategory,
  ItemDefinition,
  RecipeDefinition,
} from '../types/catalog';

export interface ItemFilterOptions {
  query?: string;
  category?: ItemCategory | 'all';
  craftableOnly?: boolean;
  buildingId?: string | 'all';
}

export interface DependencyResolveOptions {
  targetRatePerMin?: number;
  recipeOverrides?: Record<string, string>;
}

export interface DependencyNode {
  itemId: string;
  name: string;
  category: ItemCategory;
  isRaw: boolean;
  depth: number;
  requiredPerMin: number;
  recipe: RecipeDefinition | null;
  availableRecipes: RecipeDefinition[];
  buildingIds: string[];
  buildingNames: string[];
  buildingCount: number;
}

export interface DependencyEdge {
  id: string;
  fromItemId: string;
  toItemId: string;
  requiredPerMin: number;
  isCycle: boolean;
}

export interface ResourceSummaryEntry {
  itemId: string;
  name: string;
  category: ItemCategory;
  requiredPerMin: number;
  recipeName: string | null;
  buildingNames: string[];
  buildingCount: number;
}

export interface DownstreamUsage {
  itemId: string;
  itemName: string;
  category: ItemCategory;
  recipeId: string;
  recipeName: string;
  inputPerMin: number;
  outputPerMin: number;
}

export interface DependencyGraphResult {
  targetItemId: string;
  targetRatePerMin: number;
  defaultRatePerMin: number;
  nodes: DependencyNode[];
  edges: DependencyEdge[];
  rawResources: ResourceSummaryEntry[];
  intermediateResources: ResourceSummaryEntry[];
  maxDepth: number;
  hasCycles: boolean;
}

function roundRate(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Returns all recipes in the catalog that produce the given itemId.
 */
export function getProducingRecipes(
  catalog: GameCatalog,
  itemId: string
): RecipeDefinition[] {
  return catalog.recipes.filter((r) =>
    r.outputs.some((o) => o.itemId === itemId && o.perMinute > 0)
  );
}

/**
 * Returns true if the item has at least one crafting recipe with one or more inputs.
 */
export function isCraftableItem(catalog: GameCatalog, itemId: string): boolean {
  return getProducingRecipes(catalog, itemId).some((r) => r.inputs.length > 0);
}

/**
 * Deterministically picks the active recipe for an item:
 * 1. If a valid recipeOverride exists for this itemId, use it.
 * 2. Otherwise prefer the first recipe with inputs (crafting recipe).
 * 3. Otherwise fall back to the first zero-input extraction recipe, or null.
 */
export function selectRecipeForItem(
  catalog: GameCatalog,
  itemId: string,
  recipeOverrides?: Record<string, string>
): RecipeDefinition | null {
  const candidates = getProducingRecipes(catalog, itemId);
  if (candidates.length === 0) return null;

  const overrideId = recipeOverrides?.[itemId];
  if (overrideId) {
    const matched = candidates.find((r) => r.id === overrideId);
    if (matched) return matched;
  }

  const craftingRecipe = candidates.find((r) => r.inputs.length > 0);
  return craftingRecipe ?? candidates[0];
}

/**
 * Filters catalog items by search query (matching item name, item ID,
 * producing recipe names, or producing building names), ItemCategory, and craftability.
 */
export function filterCatalogItems(
  catalog: GameCatalog,
  options: ItemFilterOptions = {}
): ItemDefinition[] {
  const query = (options.query ?? '').trim().toLowerCase();
  const category = options.category ?? 'all';
  const craftableOnly = options.craftableOnly ?? false;
  const buildingId = options.buildingId ?? 'all';

  const buildingMap = new Map<string, BuildingDefinition>(
    catalog.buildings.map((b) => [b.id, b])
  );

  return catalog.items.filter((item) => {
    if (category !== 'all' && item.category !== category) {
      return false;
    }

    const recipes = getProducingRecipes(catalog, item.id);
    if (craftableOnly && !recipes.some((r) => r.inputs.length > 0)) {
      return false;
    }

    if (
      buildingId !== 'all' &&
      !recipes.some((r) => r.buildingIds.includes(buildingId))
    ) {
      return false;
    }

    if (!query) {
      return true;
    }

    if (
      item.name.toLowerCase().includes(query) ||
      item.id.toLowerCase().includes(query)
    ) {
      return true;
    }

    for (const recipe of recipes) {
      if (recipe.name.toLowerCase().includes(query)) {
        return true;
      }
      for (const bId of recipe.buildingIds) {
        const b = buildingMap.get(bId);
        if (
          bId.toLowerCase().includes(query) ||
          (b && b.name.toLowerCase().includes(query))
        ) {
          return true;
        }
      }
    }

    return false;
  });
}

/**
 * Returns all items/recipes that directly consume the given itemId.
 */
export function getDownstreamUsage(
  catalog: GameCatalog,
  itemId: string
): DownstreamUsage[] {
  const itemMap = new Map<string, ItemDefinition>(
    catalog.items.map((i) => [i.id, i])
  );
  const usages: DownstreamUsage[] = [];

  for (const recipe of catalog.recipes) {
    const inputEntry = recipe.inputs.find((i) => i.itemId === itemId);
    if (!inputEntry) continue;

    for (const outputEntry of recipe.outputs) {
      const outItem = itemMap.get(outputEntry.itemId);
      if (!outItem) continue;
      usages.push({
        itemId: outItem.id,
        itemName: outItem.name,
        category: outItem.category,
        recipeId: recipe.id,
        recipeName: recipe.name,
        inputPerMin: inputEntry.perMinute,
        outputPerMin: outputEntry.perMinute,
      });
    }
  }

  return usages;
}

/**
 * Recursively resolves all upstream crafting dependencies for targetItemId
 * down to terminal raw/base resources, scaling rates and aggregating shared
 * intermediate and raw resource demands across diamond paths.
 */
export function resolveItemDependencies(
  catalog: GameCatalog,
  targetItemId: string,
  options: DependencyResolveOptions = {}
): DependencyGraphResult {
  const itemMap = new Map<string, ItemDefinition>(
    catalog.items.map((i) => [i.id, i])
  );
  const buildingMap = new Map<string, BuildingDefinition>(
    catalog.buildings.map((b) => [b.id, b])
  );

  const targetRecipe = selectRecipeForItem(
    catalog,
    targetItemId,
    options.recipeOverrides
  );
  const targetOutput = targetRecipe?.outputs.find(
    (o) => o.itemId === targetItemId
  );
  const defaultRatePerMin =
    targetOutput && targetOutput.perMinute > 0 ? targetOutput.perMinute : 1;

  const targetRatePerMin =
    typeof options.targetRatePerMin === 'number' &&
    Number.isFinite(options.targetRatePerMin) &&
    options.targetRatePerMin > 0
      ? options.targetRatePerMin
      : defaultRatePerMin;

  const nodeDemand = new Map<string, number>();
  const nodeDepth = new Map<string, number>();
  const nodeRecipe = new Map<string, RecipeDefinition | null>();
  const edgeMap = new Map<
    string,
    { fromItemId: string; toItemId: string; requiredPerMin: number; isCycle: boolean }
  >();
  let hasCycles = false;

  const visit = (
    itemId: string,
    requiredPerMin: number,
    depth: number,
    stack: Set<string>
  ) => {
    nodeDemand.set(itemId, (nodeDemand.get(itemId) ?? 0) + requiredPerMin);
    nodeDepth.set(itemId, Math.max(nodeDepth.get(itemId) ?? 0, depth));

    const recipe = selectRecipeForItem(catalog, itemId, options.recipeOverrides);
    if (!nodeRecipe.has(itemId)) {
      nodeRecipe.set(itemId, recipe);
    }

    if (!recipe || recipe.inputs.length === 0) {
      return;
    }

    const outputRate =
      recipe.outputs.find((o) => o.itemId === itemId)?.perMinute ?? 0;
    if (outputRate <= 0) {
      return;
    }

    const scale = requiredPerMin / outputRate;
    const nextStack = new Set(stack);
    nextStack.add(itemId);

    for (const input of recipe.inputs) {
      const inputDemand = input.perMinute * scale;
      const edgeKey = `${input.itemId}->${itemId}`;
      const isCycle = nextStack.has(input.itemId);

      const existingEdge = edgeMap.get(edgeKey);
      if (existingEdge) {
        existingEdge.requiredPerMin += inputDemand;
        existingEdge.isCycle = existingEdge.isCycle || isCycle;
      } else {
        edgeMap.set(edgeKey, {
          fromItemId: input.itemId,
          toItemId: itemId,
          requiredPerMin: inputDemand,
          isCycle,
        });
      }

      if (isCycle) {
        hasCycles = true;
        continue;
      }

      visit(input.itemId, inputDemand, depth + 1, nextStack);
    }
  };

  visit(targetItemId, targetRatePerMin, 0, new Set<string>());

  let maxDepth = 0;
  const nodes: DependencyNode[] = [];

  for (const [itemId, rawDemand] of nodeDemand.entries()) {
    const itemDef = itemMap.get(itemId);
    const recipe = nodeRecipe.get(itemId) ?? null;
    const availableRecipes = getProducingRecipes(catalog, itemId);
    const depth = nodeDepth.get(itemId) ?? 0;
    if (depth > maxDepth) maxDepth = depth;

    const isRaw = !recipe || recipe.inputs.length === 0;
    const outputRate =
      recipe?.outputs.find((o) => o.itemId === itemId)?.perMinute ?? 0;
    const buildingCount =
      outputRate > 0 ? roundRate(rawDemand / outputRate) : 0;
    const buildingIds = recipe ? [...recipe.buildingIds] : [];
    const buildingNames = buildingIds.map(
      (bId) => buildingMap.get(bId)?.name ?? bId
    );

    nodes.push({
      itemId,
      name: itemDef?.name ?? itemId,
      category: itemDef?.category ?? 'raw',
      isRaw,
      depth,
      requiredPerMin: roundRate(rawDemand),
      recipe,
      availableRecipes,
      buildingIds,
      buildingNames,
      buildingCount,
    });
  }

  nodes.sort((a, b) => {
    if (b.depth !== a.depth) return b.depth - a.depth;
    return a.name.localeCompare(b.name);
  });

  const edges: DependencyEdge[] = Array.from(edgeMap.entries()).map(
    ([id, edge]) => ({
      id,
      fromItemId: edge.fromItemId,
      toItemId: edge.toItemId,
      requiredPerMin: roundRate(edge.requiredPerMin),
      isCycle: edge.isCycle,
    })
  );

  const rawResources: ResourceSummaryEntry[] = nodes
    .filter((n) => n.isRaw)
    .map((n) => ({
      itemId: n.itemId,
      name: n.name,
      category: n.category,
      requiredPerMin: n.requiredPerMin,
      recipeName: n.recipe?.name ?? null,
      buildingNames: n.buildingNames,
      buildingCount: n.buildingCount,
    }))
    .sort((a, b) => b.requiredPerMin - a.requiredPerMin || a.name.localeCompare(b.name));

  const intermediateResources: ResourceSummaryEntry[] = nodes
    .filter((n) => !n.isRaw && n.itemId !== targetItemId)
    .map((n) => ({
      itemId: n.itemId,
      name: n.name,
      category: n.category,
      requiredPerMin: n.requiredPerMin,
      recipeName: n.recipe?.name ?? null,
      buildingNames: n.buildingNames,
      buildingCount: n.buildingCount,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    targetItemId,
    targetRatePerMin: roundRate(targetRatePerMin),
    defaultRatePerMin,
    nodes,
    edges,
    rawResources,
    intermediateResources,
    maxDepth,
    hasCycles,
  };
}

export interface FullGraphNode {
  itemId: string;
  name: string;
  category: ItemCategory;
  isRaw: boolean;
  tier: number;
  primaryRecipe: RecipeDefinition | null;
  buildingIds: string[];
  buildingNames: string[];
  upstreamCount: number;
  downstreamCount: number;
}

export interface FullGraphEdge {
  id: string;
  fromItemId: string;
  toItemId: string;
  recipeId: string;
  recipeName: string;
  inputPerMin: number;
  outputPerMin: number;
  isCycle: boolean;
}

export interface FullItemRelationshipGraph {
  nodes: FullGraphNode[];
  edges: FullGraphEdge[];
  maxTier: number;
  hasCycles: boolean;
}

export interface ItemLineage {
  ancestors: Set<string>;
  descendants: Set<string>;
}

/**
 * Builds the complete item-to-item crafting relationship graph across every item
 * in the active GameCatalog, assigning deterministic topological tiers from
 * raw/base resources (tier 0) up to top-level advanced items.
 */
export function buildFullItemRelationshipGraph(
  catalog: GameCatalog
): FullItemRelationshipGraph {
  const itemSet = new Set(catalog.items.map((i) => i.id));
  const buildingMap = new Map<string, BuildingDefinition>(
    catalog.buildings.map((b) => [b.id, b])
  );

  // Deduplicate ingredient -> product edges across recipes while preserving recipe info
  const edgeMap = new Map<string, FullGraphEdge>();
  const incomingByItem = new Map<string, string[]>();
  const outgoingByItem = new Map<string, string[]>();

  for (const item of catalog.items) {
    incomingByItem.set(item.id, []);
    outgoingByItem.set(item.id, []);
  }

  for (const recipe of catalog.recipes) {
    if (recipe.inputs.length === 0) continue;
    for (const input of recipe.inputs) {
      if (!itemSet.has(input.itemId)) continue;
      for (const output of recipe.outputs) {
        if (!itemSet.has(output.itemId)) continue;
        const edgeId = `${input.itemId}->${output.itemId}`;
        if (!edgeMap.has(edgeId)) {
          edgeMap.set(edgeId, {
            id: edgeId,
            fromItemId: input.itemId,
            toItemId: output.itemId,
            recipeId: recipe.id,
            recipeName: recipe.name,
            inputPerMin: input.perMinute,
            outputPerMin: output.perMinute,
            isCycle: false,
          });
          incomingByItem.get(output.itemId)!.push(input.itemId);
          outgoingByItem.get(input.itemId)!.push(output.itemId);
        }
      }
    }
  }

  // Compute longest-path topological tier from raw items with cycle detection
  const memoTier = new Map<string, number>();
  let hasCycles = false;

  const computeTier = (itemId: string, stack: Set<string>): number => {
    const cached = memoTier.get(itemId);
    if (cached !== undefined) return cached;

    const parents = incomingByItem.get(itemId) ?? [];
    if (parents.length === 0) {
      memoTier.set(itemId, 0);
      return 0;
    }

    const nextStack = new Set(stack);
    nextStack.add(itemId);

    let maxParentTier = -1;
    for (const parentId of parents) {
      if (nextStack.has(parentId)) {
        hasCycles = true;
        const cycleEdge = edgeMap.get(`${parentId}->${itemId}`);
        if (cycleEdge) cycleEdge.isCycle = true;
        continue;
      }
      const pTier = computeTier(parentId, nextStack);
      if (pTier > maxParentTier) {
        maxParentTier = pTier;
      }
    }

    const tier = maxParentTier + 1;
    memoTier.set(itemId, tier);
    return tier;
  };

  for (const item of catalog.items) {
    computeTier(item.id, new Set<string>());
  }

  let maxTier = 0;
  const nodes: FullGraphNode[] = catalog.items.map((item) => {
    const tier = memoTier.get(item.id) ?? 0;
    if (tier > maxTier) maxTier = tier;

    const primaryRecipe = selectRecipeForItem(catalog, item.id);
    const isRaw = !primaryRecipe || primaryRecipe.inputs.length === 0;
    const buildingIds = primaryRecipe ? [...primaryRecipe.buildingIds] : [];
    const buildingNames = buildingIds.map(
      (bId) => buildingMap.get(bId)?.name ?? bId
    );

    return {
      itemId: item.id,
      name: item.name,
      category: item.category,
      isRaw,
      tier,
      primaryRecipe,
      buildingIds,
      buildingNames,
      upstreamCount: (incomingByItem.get(item.id) ?? []).length,
      downstreamCount: (outgoingByItem.get(item.id) ?? []).length,
    };
  });

  nodes.sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name));

  return {
    nodes,
    edges: Array.from(edgeMap.values()),
    maxTier,
    hasCycles,
  };
}

/**
 * Computes all upstream ancestors (down to raw resources) and downstream descendants
 * for a given itemId inside a FullItemRelationshipGraph.
 */
export function getItemLineage(
  graph: FullItemRelationshipGraph,
  itemId: string
): ItemLineage {
  const incoming = new Map<string, string[]>();
  const outgoing = new Map<string, string[]>();

  for (const edge of graph.edges) {
    const inc = incoming.get(edge.toItemId) ?? [];
    inc.push(edge.fromItemId);
    incoming.set(edge.toItemId, inc);

    const out = outgoing.get(edge.fromItemId) ?? [];
    out.push(edge.toItemId);
    outgoing.set(edge.fromItemId, out);
  }

  const ancestors = new Set<string>();
  const upQueue = [...(incoming.get(itemId) ?? [])];
  while (upQueue.length > 0) {
    const curr = upQueue.shift()!;
    if (curr === itemId || ancestors.has(curr)) continue;
    ancestors.add(curr);
    for (const parent of incoming.get(curr) ?? []) {
      if (!ancestors.has(parent)) upQueue.push(parent);
    }
  }

  const descendants = new Set<string>();
  const downQueue = [...(outgoing.get(itemId) ?? [])];
  while (downQueue.length > 0) {
    const curr = downQueue.shift()!;
    if (curr === itemId || descendants.has(curr)) continue;
    descendants.add(curr);
    for (const child of outgoing.get(curr) ?? []) {
      if (!descendants.has(child)) downQueue.push(child);
    }
  }

  return { ancestors, descendants };
}

export interface StationVersionRate {
  versionId: string;
  label: string;
  speedMultiplier: number;
  ratePerMin: number;
}

export interface RecipeStationRates {
  buildingId: string;
  buildingName: string;
  category: BuildingDefinition['category'];
  versions: StationVersionRate[];
}

export interface ItemRecipeDetail {
  recipeId: string;
  recipeName: string;
  outputPerMin: number;
  inputs: Array<{
    itemId: string;
    name: string;
    category: ItemCategory;
    perMinute: number;
  }>;
  stations: RecipeStationRates[];
}

export interface ItemProductionDetails {
  itemId: string;
  name: string;
  category: ItemCategory;
  recipes: ItemRecipeDetail[];
}

/**
 * Returns every producing recipe for itemId along with all compatible workstations
 * and their exact per-version production rates (output.perMinute * version.speedMultiplier).
 */
export function getItemProductionDetails(
  catalog: GameCatalog,
  itemId: string
): ItemProductionDetails | null {
  const itemDef = catalog.items.find((i) => i.id === itemId);
  if (!itemDef) return null;

  const itemMap = new Map<string, ItemDefinition>(
    catalog.items.map((i) => [i.id, i])
  );
  const buildingMap = new Map<string, BuildingDefinition>(
    catalog.buildings.map((b) => [b.id, b])
  );

  const producingRecipes = getProducingRecipes(catalog, itemId);

  const recipes: ItemRecipeDetail[] = producingRecipes.map((recipe) => {
    const outEntry = recipe.outputs.find((o) => o.itemId === itemId);
    const outputPerMin = outEntry?.perMinute ?? 0;

    const inputs = recipe.inputs.map((inp) => {
      const inpDef = itemMap.get(inp.itemId);
      return {
        itemId: inp.itemId,
        name: inpDef?.name ?? inp.itemId,
        category: inpDef?.category ?? 'raw',
        perMinute: inp.perMinute,
      };
    });

    const stations: RecipeStationRates[] = recipe.buildingIds.map((bId) => {
      const bDef = buildingMap.get(bId);
      const versions: StationVersionRate[] = bDef
        ? bDef.versions.map((v) => ({
            versionId: v.versionId,
            label: v.label,
            speedMultiplier: v.speedMultiplier,
            ratePerMin: roundRate(outputPerMin * v.speedMultiplier),
          }))
        : [
            {
              versionId: 'v1',
              label: `${bId} v.1`,
              speedMultiplier: 1,
              ratePerMin: roundRate(outputPerMin),
            },
          ];

      return {
        buildingId: bId,
        buildingName: bDef?.name ?? bId,
        category: bDef?.category ?? 'manufacturing',
        versions,
      };
    });

    return {
      recipeId: recipe.id,
      recipeName: recipe.name,
      outputPerMin,
      inputs,
      stations,
    };
  });

  return {
    itemId: itemDef.id,
    name: itemDef.name,
    category: itemDef.category,
    recipes,
  };
}
