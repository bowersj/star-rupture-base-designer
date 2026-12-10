export type CoreThermalStatus = 'ok' | 'warning' | 'critical' | 'overheated';
export type RailThroughputStatus = 'ok' | 'near-limit' | 'bottleneck';

export interface CoreThermalMetrics {
  coreId: string;
  label: string;
  level: number;
  baseCoolingCapacity: number;
  amplifierCoolingBonus: number;
  effectiveMaxHeat: number;
  currentHeatLoad: number;
  utilizationPercent: number;
  status: CoreThermalStatus;
  coveredBuildingIds: string[];
  overlappingBuildingIds: string[];
}

export interface ItemProductionBalance {
  itemId: string;
  producedPerMin: number;
  consumedPerMin: number;
  netPerMin: number;
}

export interface BuildingRateEntry {
  itemId: string;
  perMinute: number;
}

export interface BuildingProductionRate {
  placedBuildingId: string;
  recipeId: string;
  inputsPerMin: BuildingRateEntry[];
  outputsPerMin: BuildingRateEntry[];
}

export interface RailThroughputMetrics {
  placedRailId: string;
  railId: string;
  requiredItemsPerMin: number;
  maxCapacityPerMin: number;
  utilizationPercent: number;
  status: RailThroughputStatus;
}

export interface SimulationMetrics {
  cores: CoreThermalMetrics[];
  unshieldedBuildingIds: string[];
  power: {
    generatedMW: number;
    consumedMW: number;
    netMW: number;
  };
  production: {
    items: ItemProductionBalance[];
    buildingRates: BuildingProductionRate[];
  };
  rails: RailThroughputMetrics[];
}
