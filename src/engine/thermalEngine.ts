import type {
  BaseCoreLevel,
  BuildingDefinition,
  BuildingVersion,
  GameCatalog,
} from '../types/catalog';
import type { BaseDesignDocument } from '../types/design';
import type { CoreThermalMetrics, CoreThermalStatus } from '../types/simulation';
import { euclideanDistance, getBuildingCenter } from './gridGeometry';

export interface ThermalSimulationResult {
  cores: CoreThermalMetrics[];
  unshieldedBuildingIds: string[];
}

export function classifyCoreThermalStatus(
  utilizationPercent: number
): CoreThermalStatus {
  if (utilizationPercent > 100) return 'overheated';
  if (utilizationPercent >= 90) return 'critical';
  if (utilizationPercent >= 75) return 'warning';
  return 'ok';
}

export function getSuggestedCoreRemediation(
  core: CoreThermalMetrics,
  catalog: GameCatalog
): string | null {
  if (core.status === 'ok') return null;

  const excess = Math.max(0, Math.ceil(core.currentHeatLoad - core.effectiveMaxHeat));
  const nextLevel = catalog.baseCoreLevels
    .filter((lvl) => lvl.level > core.level)
    .sort((a, b) => a.level - b.level)
    .find((lvl) => lvl.coolingCapacity + core.amplifierCoolingBonus >= core.currentHeatLoad);

  const ampsNeeded = excess > 0 ? Math.ceil(excess / 50) : 1;

  if (core.status === 'overheated') {
    if (nextLevel) {
      return `Overheated by +${excess} heat! Upgrade to ${nextLevel.label} (${nextLevel.coolingCapacity.toLocaleString()} cap) or add ${ampsNeeded}× Amplifier v.1.`;
    }
    return `Overheated by +${excess} heat! Add ${ampsNeeded}× Amplifier v.1 or split buildings to another Base Core.`;
  }

  if (core.status === 'critical') {
    const nextLvl = catalog.baseCoreLevels.find((l) => l.level === core.level + 1);
    return nextLvl
      ? `Near max heat (${core.utilizationPercent.toFixed(1)}%). Consider upgrading to ${nextLvl.label} or adding Amplifiers.`
      : `Near max heat (${core.utilizationPercent.toFixed(1)}%). Add Amplifiers or offload buildings to a secondary Core.`;
  }

  return `Approaching heat limit (${core.utilizationPercent.toFixed(1)}%). Monitor before adding heavy machinery.`;
}

export function simulateThermal(
  design: BaseDesignDocument,
  catalog: GameCatalog
): ThermalSimulationResult {
  const coreLevelMap = new Map<number, BaseCoreLevel>(
    catalog.baseCoreLevels.map((lvl) => [lvl.level, lvl])
  );
  const buildingMap = new Map<string, BuildingDefinition>(
    catalog.buildings.map((b) => [b.id, b])
  );

  // Precompute which cores cover each building
  const buildingToCoreIds = new Map<string, string[]>();
  const coreToBuildings = new Map<
    string,
    Array<{ id: string; version: BuildingVersion }>
  >();

  for (const core of design.baseCores) {
    coreToBuildings.set(core.id, []);
  }

  const unshieldedBuildingIds: string[] = [];

  for (const placed of design.buildings) {
    const def = buildingMap.get(placed.buildingId);
    if (!def) continue;
    const version =
      def.versions.find((v) => v.versionId === placed.versionId) ?? def.versions[0];
    if (!version) continue;

    const center = getBuildingCenter(placed, def);
    const coveringCores: string[] = [];

    for (const core of design.baseCores) {
      const levelSpec = coreLevelMap.get(core.level) ?? catalog.baseCoreLevels[0];
      if (!levelSpec) continue;
      // Core center is at (core.x + 0.5, core.y + 0.5)
      const dist = euclideanDistance(center.x, center.y, core.x + 0.5, core.y + 0.5);
      if (dist <= levelSpec.radius) {
        coveringCores.push(core.id);
        coreToBuildings.get(core.id)?.push({ id: placed.id, version });
      }
    }

    buildingToCoreIds.set(placed.id, coveringCores);
    if (coveringCores.length === 0) {
      unshieldedBuildingIds.push(placed.id);
    }
  }

  const cores: CoreThermalMetrics[] = design.baseCores.map((core) => {
    const levelSpec = coreLevelMap.get(core.level) ?? catalog.baseCoreLevels[0];
    const baseCoolingCapacity = levelSpec ? levelSpec.coolingCapacity : 1000;
    const coveredEntries = coreToBuildings.get(core.id) ?? [];

    let amplifierCoolingBonus = 0;
    let currentHeatLoad = 0;
    const coveredBuildingIds: string[] = [];
    const overlappingBuildingIds: string[] = [];

    for (const entry of coveredEntries) {
      coveredBuildingIds.push(entry.id);
      if (entry.version.coolingBonus && entry.version.coolingBonus > 0) {
        amplifierCoolingBonus += entry.version.coolingBonus;
      }
      if (entry.version.heatLoad > 0) {
        currentHeatLoad += entry.version.heatLoad;
      }
      const owners = buildingToCoreIds.get(entry.id) ?? [];
      if (owners.length > 1) {
        overlappingBuildingIds.push(entry.id);
      }
    }

    const effectiveMaxHeat = baseCoolingCapacity + amplifierCoolingBonus;
    const utilizationPercent =
      effectiveMaxHeat > 0
        ? Math.round((currentHeatLoad / effectiveMaxHeat) * 1000) / 10
        : 0;
    const status = classifyCoreThermalStatus(utilizationPercent);

    return {
      coreId: core.id,
      label: core.label,
      level: core.level,
      baseCoolingCapacity,
      amplifierCoolingBonus,
      effectiveMaxHeat,
      currentHeatLoad,
      utilizationPercent,
      status,
      coveredBuildingIds,
      overlappingBuildingIds,
    };
  });

  return {
    cores,
    unshieldedBuildingIds,
  };
}
