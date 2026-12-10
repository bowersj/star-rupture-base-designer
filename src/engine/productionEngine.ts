import type { BuildingDefinition, GameCatalog, RecipeDefinition } from '../types/catalog';
import type { BaseDesignDocument } from '../types/design';
import type {
  BuildingProductionRate,
  ItemProductionBalance,
} from '../types/simulation';

export interface ProductionSimulationResult {
  power: {
    generatedMW: number;
    consumedMW: number;
    netMW: number;
  };
  production: {
    items: ItemProductionBalance[];
    buildingRates: BuildingProductionRate[];
  };
}

export function simulateProduction(
  design: BaseDesignDocument,
  catalog: GameCatalog
): ProductionSimulationResult {
  const buildingMap = new Map<string, BuildingDefinition>(
    catalog.buildings.map((b) => [b.id, b])
  );
  const recipeMap = new Map<string, RecipeDefinition>(
    catalog.recipes.map((r) => [r.id, r])
  );

  let generatedMW = 0;
  let consumedMW = 0;

  const producedMap = new Map<string, number>();
  const consumedMap = new Map<string, number>();
  const buildingRates: BuildingProductionRate[] = [];

  for (const placed of design.buildings) {
    const def = buildingMap.get(placed.buildingId);
    if (!def) continue;
    const version =
      def.versions.find((v) => v.versionId === placed.versionId) ?? def.versions[0];
    if (!version) continue;

    if (version.powerMW >= 0) {
      generatedMW += version.powerMW;
    } else {
      consumedMW += Math.abs(version.powerMW);
    }

    if (!placed.recipeId) continue;
    const recipe = recipeMap.get(placed.recipeId);
    if (!recipe) continue;

    const mult = version.speedMultiplier;
    const inputsPerMin = recipe.inputs.map((inp) => {
      const rate = Math.round(inp.perMinute * mult * 100) / 100;
      consumedMap.set(inp.itemId, (consumedMap.get(inp.itemId) ?? 0) + rate);
      return { itemId: inp.itemId, perMinute: rate };
    });

    const outputsPerMin = recipe.outputs.map((out) => {
      const rate = Math.round(out.perMinute * mult * 100) / 100;
      producedMap.set(out.itemId, (producedMap.get(out.itemId) ?? 0) + rate);
      return { itemId: out.itemId, perMinute: rate };
    });

    buildingRates.push({
      placedBuildingId: placed.id,
      recipeId: recipe.id,
      inputsPerMin,
      outputsPerMin,
    });
  }

  const allItemIds = new Set<string>([
    ...producedMap.keys(),
    ...consumedMap.keys(),
  ]);

  const items: ItemProductionBalance[] = Array.from(allItemIds)
    .sort()
    .map((itemId) => {
      const producedPerMin = Math.round((producedMap.get(itemId) ?? 0) * 100) / 100;
      const consumedPerMin = Math.round((consumedMap.get(itemId) ?? 0) * 100) / 100;
      const netPerMin = Math.round((producedPerMin - consumedPerMin) * 100) / 100;
      return {
        itemId,
        producedPerMin,
        consumedPerMin,
        netPerMin,
      };
    });

  const netMW = Math.round((generatedMW - consumedMW) * 100) / 100;

  return {
    power: {
      generatedMW: Math.round(generatedMW * 100) / 100,
      consumedMW: Math.round(consumedMW * 100) / 100,
      netMW,
    },
    production: {
      items,
      buildingRates,
    },
  };
}
