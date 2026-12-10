import type { GameCatalog } from '../types/catalog';
import type { BaseDesignDocument } from '../types/design';
import type { SimulationMetrics } from '../types/simulation';
import { simulateProduction } from './productionEngine';
import { simulateRails } from './railEngine';
import { simulateThermal } from './thermalEngine';

export function simulateBase(
  design: BaseDesignDocument,
  catalog: GameCatalog
): SimulationMetrics {
  const thermal = simulateThermal(design, catalog);
  const prod = simulateProduction(design, catalog);
  const rails = simulateRails(design, catalog, prod.production.buildingRates);

  return {
    cores: thermal.cores,
    unshieldedBuildingIds: thermal.unshieldedBuildingIds,
    power: prod.power,
    production: prod.production,
    rails,
  };
}
