import type {
  BuildingDefinition,
  BuildingVersion,
  GameCatalog,
  ItemCategory,
  ItemDefinition,
  RecipeDefinition,
} from '../types/catalog';
import { getProducingRecipes, selectRecipeForItem } from './dependencyEngine';

export type FlowTierPreset = 'standard' | 'upgraded';

export interface FlowTarget {
  itemId: string;
  targetPerMin: number;
}

export interface FlowItemOverride {
  recipeId?: string;
  buildingId?: string;
  versionId?: string;
}

export interface FlowPlanDocument {
  schemaVersion: number;
  id: string;
  name: string;
  targets: FlowTarget[];
  tierPreset: FlowTierPreset;
  overrides: Record<string, FlowItemOverride>;
}

export interface FlowNode {
  itemId: string;
  name: string;
  category: ItemCategory;
  isTarget: boolean;
  isRaw: boolean;
  depth: number;
  targetPerMin: number;
  downstreamPerMin: number;
  requiredPerMin: number;
  recipe: RecipeDefinition | null;
  availableRecipes: RecipeDefinition[];
  building: BuildingDefinition | null;
  availableBuildings: BuildingDefinition[];
  version: BuildingVersion | null;
  perBuildingRate: number;
  exactBuildings: number;
  buildingCount: number;
  capacityPercent: number;
  powerMW: number;
  heatLoad: number;
}

export interface FlowEdge {
  id: string;
  fromItemId: string;
  toItemId: string;
  itemName: string;
  requiredPerMin: number;
  isCycle: boolean;
}

export interface BuildingRequirementSummary {
  key: string;
  buildingId: string;
  buildingName: string;
  versionId: string;
  versionLabel: string;
  count: number;
  powerMW: number;
  heatLoad: number;
}

export interface FlowPlanResult {
  nodes: FlowNode[];
  edges: FlowEdge[];
  targetNodes: FlowNode[];
  intermediateNodes: FlowNode[];
  rawNodes: FlowNode[];
  buildingSummary: BuildingRequirementSummary[];
  totalBuildings: number;
  totalPowerMW: number;
  totalHeatLoad: number;
  maxDepth: number;
  hasCycles: boolean;
}

function roundRate(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Returns the default target output rate (/min) for a newly added target item.
 */
export function getDefaultTargetRate(
  catalog: GameCatalog,
  itemId: string
): number {
  const recipe = selectRecipeForItem(catalog, itemId);
  const out = recipe?.outputs.find((o) => o.itemId === itemId);
  return out && out.perMinute > 0 ? out.perMinute : 1;
}

function resolveBuildingForRecipe(
  recipe: RecipeDefinition | null,
  buildingMap: Map<string, BuildingDefinition>,
  override?: FlowItemOverride
): { building: BuildingDefinition | null; availableBuildings: BuildingDefinition[] } {
  if (!recipe) {
    return { building: null, availableBuildings: [] };
  }
  const availableBuildings = recipe.buildingIds
    .map((id) => buildingMap.get(id))
    .filter((b): b is BuildingDefinition => b !== undefined);

  if (availableBuildings.length === 0) {
    return { building: null, availableBuildings: [] };
  }

  if (override?.buildingId) {
    const matched = availableBuildings.find((b) => b.id === override.buildingId);
    if (matched) {
      return { building: matched, availableBuildings };
    }
  }

  return { building: availableBuildings[0], availableBuildings };
}

function resolveVersionForBuilding(
  building: BuildingDefinition | null,
  tierPreset: FlowTierPreset,
  override?: FlowItemOverride
): BuildingVersion | null {
  if (!building || building.versions.length === 0) return null;

  if (override?.versionId) {
    const matched = building.versions.find(
      (v) => v.versionId === override.versionId
    );
    if (matched) return matched;
  }

  if (tierPreset === 'upgraded') {
    return building.versions.reduce((best, curr) =>
      curr.speedMultiplier > best.speedMultiplier ? curr : best
    );
  }

  return building.versions[0];
}

/**
 * Pure deterministic multi-target production flow resolver.
 * Resolves all targets in a FlowPlanDocument into a unified production DAG,
 * merging shared intermediates and raw resources, scaling workstation counts,
 * capacity utilization (% used), Power (MW), and Heat totals.
 */
export function resolveProductionFlow(
  catalog: GameCatalog,
  plan: Pick<FlowPlanDocument, 'targets' | 'tierPreset' | 'overrides'>
): FlowPlanResult {
  const itemMap = new Map<string, ItemDefinition>(
    catalog.items.map((i) => [i.id, i])
  );
  const buildingMap = new Map<string, BuildingDefinition>(
    catalog.buildings.map((b) => [b.id, b])
  );

  // Build flat recipe override map for selectRecipeForItem
  const recipeOverrides: Record<string, string> = {};
  for (const [itemId, ov] of Object.entries(plan.overrides ?? {})) {
    if (ov.recipeId) {
      recipeOverrides[itemId] = ov.recipeId;
    }
  }

  // Merge duplicate targets with the same itemId
  const targetDemandMap = new Map<string, number>();
  for (const t of plan.targets) {
    if (!t.itemId || !Number.isFinite(t.targetPerMin) || t.targetPerMin <= 0) {
      continue;
    }
    if (!itemMap.has(t.itemId)) continue;
    targetDemandMap.set(
      t.itemId,
      (targetDemandMap.get(t.itemId) ?? 0) + t.targetPerMin
    );
  }

  const downstreamDemandMap = new Map<string, number>();
  const depthMap = new Map<string, number>();
  const edgeMap = new Map<
    string,
    { fromItemId: string; toItemId: string; requiredPerMin: number; isCycle: boolean }
  >();
  let hasCycles = false;

  const visit = (
    itemId: string,
    demandPerMin: number,
    depth: number,
    ancestors: Set<string>,
    isRootTarget: boolean
  ) => {
    const prevDepth = depthMap.get(itemId);
    if (prevDepth === undefined || depth > prevDepth) {
      depthMap.set(itemId, depth);
    }

    if (!isRootTarget) {
      downstreamDemandMap.set(
        itemId,
        (downstreamDemandMap.get(itemId) ?? 0) + demandPerMin
      );
    }

    const recipe = selectRecipeForItem(catalog, itemId, recipeOverrides);
    if (!recipe || recipe.inputs.length === 0) {
      return;
    }

    const outputEntry = recipe.outputs.find((o) => o.itemId === itemId);
    if (!outputEntry || outputEntry.perMinute <= 0) {
      return;
    }

    const scale = demandPerMin / outputEntry.perMinute;
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(itemId);

    for (const input of recipe.inputs) {
      if (input.perMinute <= 0) continue;
      const inputRequired = input.perMinute * scale;
      const edgeKey = `${input.itemId}->${itemId}`;
      const isCycle = nextAncestors.has(input.itemId);

      const existingEdge = edgeMap.get(edgeKey);
      if (existingEdge) {
        existingEdge.requiredPerMin += inputRequired;
        existingEdge.isCycle = existingEdge.isCycle || isCycle;
      } else {
        edgeMap.set(edgeKey, {
          fromItemId: input.itemId,
          toItemId: itemId,
          requiredPerMin: inputRequired,
          isCycle,
        });
      }

      if (isCycle) {
        hasCycles = true;
        continue;
      }

      visit(input.itemId, inputRequired, depth + 1, nextAncestors, false);
    }
  };

  for (const [itemId, rate] of targetDemandMap.entries()) {
    visit(itemId, rate, 0, new Set<string>(), true);
  }

  let maxDepth = 0;
  for (const d of depthMap.values()) {
    if (d > maxDepth) maxDepth = d;
  }

  const nodes: FlowNode[] = [];
  const buildingAgg = new Map<string, BuildingRequirementSummary>();
  let totalBuildings = 0;
  let totalPowerMW = 0;
  let totalHeatLoad = 0;

  for (const [itemId, depth] of depthMap.entries()) {
    const item = itemMap.get(itemId);
    const availableRecipes = getProducingRecipes(catalog, itemId);
    const recipe = selectRecipeForItem(catalog, itemId, recipeOverrides);
    const isRaw = !recipe || recipe.inputs.length === 0;
    const targetPerMin = roundRate(targetDemandMap.get(itemId) ?? 0);
    const downstreamPerMin = roundRate(downstreamDemandMap.get(itemId) ?? 0);
    const requiredPerMin = roundRate(targetPerMin + downstreamPerMin);
    const isTarget = targetPerMin > 0;

    const override = plan.overrides?.[itemId];
    const { building, availableBuildings } = resolveBuildingForRecipe(
      recipe,
      buildingMap,
      override
    );
    const version = resolveVersionForBuilding(
      building,
      plan.tierPreset,
      override
    );

    const outputEntry = recipe?.outputs.find((o) => o.itemId === itemId);
    const baseOutputPerMin =
      outputEntry && outputEntry.perMinute > 0 ? outputEntry.perMinute : 0;
    const speedMultiplier = version?.speedMultiplier ?? 1;
    const perBuildingRate = roundRate(baseOutputPerMin * speedMultiplier);

    const exactBuildings =
      perBuildingRate > 0 ? roundRate(requiredPerMin / perBuildingRate) : 0;
    const buildingCount =
      exactBuildings > 0 ? Math.ceil(exactBuildings - 1e-9) : 0;
    const capacityPercent =
      buildingCount > 0
        ? Math.min(100, roundRate((exactBuildings / buildingCount) * 100))
        : 0;

    const powerMW = roundRate(buildingCount * (version?.powerMW ?? 0));
    const heatLoad = roundRate(buildingCount * (version?.heatLoad ?? 0));

    if (building && version && buildingCount > 0) {
      const aggKey = `${building.id}@${version.versionId}`;
      const existing = buildingAgg.get(aggKey);
      if (existing) {
        existing.count += buildingCount;
        existing.powerMW = roundRate(existing.powerMW + powerMW);
        existing.heatLoad = roundRate(existing.heatLoad + heatLoad);
      } else {
        buildingAgg.set(aggKey, {
          key: aggKey,
          buildingId: building.id,
          buildingName: building.name,
          versionId: version.versionId,
          versionLabel: version.label,
          count: buildingCount,
          powerMW,
          heatLoad,
        });
      }
      totalBuildings += buildingCount;
      totalPowerMW = roundRate(totalPowerMW + powerMW);
      totalHeatLoad = roundRate(totalHeatLoad + heatLoad);
    }

    nodes.push({
      itemId,
      name: item?.name ?? itemId,
      category: item?.category ?? 'raw',
      isTarget,
      isRaw,
      depth,
      targetPerMin,
      downstreamPerMin,
      requiredPerMin,
      recipe,
      availableRecipes,
      building,
      availableBuildings,
      version,
      perBuildingRate,
      exactBuildings,
      buildingCount,
      capacityPercent,
      powerMW,
      heatLoad,
    });
  }

  nodes.sort((a, b) => a.depth - b.depth || a.name.localeCompare(b.name));

  const edges: FlowEdge[] = Array.from(edgeMap.values())
    .map((e) => ({
      id: `${e.fromItemId}->${e.toItemId}`,
      fromItemId: e.fromItemId,
      toItemId: e.toItemId,
      itemName: itemMap.get(e.fromItemId)?.name ?? e.fromItemId,
      requiredPerMin: roundRate(e.requiredPerMin),
      isCycle: e.isCycle,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));

  const targetNodes = nodes.filter((n) => n.isTarget);
  const rawNodes = nodes.filter((n) => n.isRaw && !n.isTarget);
  const intermediateNodes = nodes.filter((n) => !n.isRaw && !n.isTarget);

  const buildingSummary = Array.from(buildingAgg.values()).sort(
    (a, b) => b.count - a.count || a.buildingName.localeCompare(b.buildingName)
  );

  return {
    nodes,
    edges,
    targetNodes,
    intermediateNodes,
    rawNodes,
    buildingSummary,
    totalBuildings,
    totalPowerMW,
    totalHeatLoad,
    maxDepth,
    hasCycles,
  };
}
