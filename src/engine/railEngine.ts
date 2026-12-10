import type { GameCatalog, RailDefinition } from '../types/catalog';
import type { BaseDesignDocument } from '../types/design';
import type {
  BuildingProductionRate,
  RailThroughputMetrics,
  RailThroughputStatus,
} from '../types/simulation';

export function classifyRailStatus(
  utilizationPercent: number
): RailThroughputStatus {
  if (utilizationPercent > 100) return 'bottleneck';
  if (utilizationPercent >= 85) return 'near-limit';
  return 'ok';
}

export function getSuggestedRailUpgrade(
  railMetric: RailThroughputMetrics,
  catalog: GameCatalog
): RailDefinition | null {
  if (railMetric.status !== 'bottleneck') return null;
  const candidates = catalog.rails
    .filter((r) => r.speedPerMinute * r.lanes >= railMetric.requiredItemsPerMin)
    .sort((a, b) => a.speedPerMinute * a.lanes - b.speedPerMinute * b.lanes);
  return candidates[0] ?? null;
}

export function simulateRails(
  design: BaseDesignDocument,
  catalog: GameCatalog,
  buildingRates: BuildingProductionRate[]
): RailThroughputMetrics[] {
  const railMap = new Map<string, RailDefinition>(
    catalog.rails.map((r) => [r.id, r])
  );
  const rateByBuildingId = new Map<string, BuildingProductionRate>(
    buildingRates.map((br) => [br.placedBuildingId, br])
  );

  return design.rails.map((placedRail) => {
    const railDef = railMap.get(placedRail.railId) ?? catalog.rails[0];
    const maxCapacityPerMin = railDef
      ? railDef.speedPerMinute * railDef.lanes
      : 120;

    let requiredItemsPerMin = 0;

    if (
      typeof placedRail.flowOverridePerMin === 'number' &&
      placedRail.flowOverridePerMin >= 0
    ) {
      requiredItemsPerMin = placedRail.flowOverridePerMin;
    } else {
      const fromRate = rateByBuildingId.get(placedRail.fromBuildingId);
      const toRate = rateByBuildingId.get(placedRail.toBuildingId);

      if (placedRail.itemId) {
        const outMatch = fromRate?.outputsPerMin.find(
          (o) => o.itemId === placedRail.itemId
        );
        const inMatch = toRate?.inputsPerMin.find(
          (i) => i.itemId === placedRail.itemId
        );
        requiredItemsPerMin = Math.max(
          outMatch?.perMinute ?? 0,
          inMatch?.perMinute ?? 0
        );
      } else if (fromRate && fromRate.outputsPerMin.length > 0) {
        requiredItemsPerMin = fromRate.outputsPerMin.reduce(
          (sum, o) => sum + o.perMinute,
          0
        );
      } else if (toRate && toRate.inputsPerMin.length > 0) {
        requiredItemsPerMin = toRate.inputsPerMin.reduce(
          (sum, i) => sum + i.perMinute,
          0
        );
      }
    }

    const utilizationPercent =
      maxCapacityPerMin > 0
        ? Math.round((requiredItemsPerMin / maxCapacityPerMin) * 1000) / 10
        : 0;
    const status = classifyRailStatus(utilizationPercent);

    return {
      placedRailId: placedRail.id,
      railId: placedRail.railId,
      requiredItemsPerMin: Math.round(requiredItemsPerMin * 100) / 100,
      maxCapacityPerMin,
      utilizationPercent,
      status,
    };
  });
}
