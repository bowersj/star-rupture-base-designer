import { describe, expect, it } from 'vitest';
import catalogJson from '../src/data/catalog.json';
import {
  getSuggestedCoreRemediation,
  simulateThermal,
} from '../src/engine/thermalEngine';
import type { GameCatalog } from '../src/types/catalog';
import type { BaseDesignDocument } from '../src/types/design';

const catalog = catalogJson as GameCatalog;

describe('features/multi-core-thermal-management', () => {
  it('AC-1: calculates independent heat budgets for multiple non-overlapping cores of different levels', () => {
    const design: BaseDesignDocument = {
      schemaVersion: 1,
      name: 'Multi-Core Test',
      gridSize: { width: 64, height: 48 },
      baseCores: [
        { id: 'core-a', label: 'Core A', level: 1, x: 12, y: 20, floor: 0 }, // 1000 cap, r=24
        { id: 'core-b', label: 'Core B', level: 2, x: 75, y: 20, floor: 0 }, // 2500 cap, r=30
      ],
      buildings: [
        // Facturer v1 (500) + Assembler v2 (260) = 760 -> 76% -> warning
        { id: 'b1', buildingId: 'facturer', versionId: 'v1', x: 4, y: 16, floor: 0, rotation: 0 },
        { id: 'b2', buildingId: 'assembler', versionId: 'v2', x: 14, y: 18, floor: 0, rotation: 0 },
        // Facturer v1 (500) inside Core B (2500) -> 20% -> ok
        { id: 'b3', buildingId: 'facturer', versionId: 'v1', x: 70, y: 18, floor: 0, rotation: 0 },
      ],
      rails: [],
    };

    const res = simulateThermal(design, catalog);
    const coreA = res.cores.find((c) => c.coreId === 'core-a')!;
    const coreB = res.cores.find((c) => c.coreId === 'core-b')!;

    expect(coreA.currentHeatLoad).toBe(760);
    expect(coreA.utilizationPercent).toBe(76);
    expect(coreA.status).toBe('warning');

    expect(coreB.currentHeatLoad).toBe(500);
    expect(coreB.utilizationPercent).toBe(20);
    expect(coreB.status).toBe('ok');
    expect(res.unshieldedBuildingIds).toEqual([]);
  });

  it('AC-2: upgrading a core level drops utilization and clears critical/overheated status', () => {
    const base: BaseDesignDocument = {
      schemaVersion: 1,
      name: 'Upgrade Test',
      gridSize: { width: 64, height: 48 },
      baseCores: [{ id: 'c1', label: 'Main', level: 1, x: 20, y: 20, floor: 0 }],
      buildings: [
        // Facturer v1 (500) + Thermal Power Gen v1 (400) + Solar v1 (5) = 905 / 1000 -> 90.5% critical
        { id: 'b1', buildingId: 'facturer', versionId: 'v1', x: 16, y: 18, floor: 0, rotation: 0 },
        { id: 'b2', buildingId: 'thermal-power-generator', versionId: 'v1', x: 21, y: 18, floor: 0, rotation: 0 },
        { id: 'b3', buildingId: 'solar-generator', versionId: 'v1', x: 24, y: 21, floor: 0, rotation: 0 },
      ],
      rails: [],
    };

    const before = simulateThermal(base, catalog).cores[0];
    expect(before.status).toBe('critical');

    const upgraded: BaseDesignDocument = {
      ...base,
      baseCores: [{ ...base.baseCores[0], level: 2 }],
    };
    const after = simulateThermal(upgraded, catalog).cores[0];
    expect(after.effectiveMaxHeat).toBe(2500);
    expect(after.status).toBe('ok');
  });

  it('AC-3: adds Base Core Amplifier cooling bonuses to effectiveMaxHeat', () => {
    const design: BaseDesignDocument = {
      schemaVersion: 1,
      name: 'Amplifier Test',
      gridSize: { width: 64, height: 48 },
      baseCores: [{ id: 'c1', label: 'Main', level: 1, x: 20, y: 20, floor: 0 }],
      buildings: [
        { id: 'a1', buildingId: 'base-core-amplifier', versionId: 'v1', x: 18, y: 19, floor: 0, rotation: 0 },
        { id: 'a2', buildingId: 'base-core-amplifier', versionId: 'v1', x: 21, y: 19, floor: 0, rotation: 0 },
      ],
      rails: [],
    };

    const core = simulateThermal(design, catalog).cores[0];
    expect(core.baseCoolingCapacity).toBe(1000);
    expect(core.amplifierCoolingBonus).toBe(100);
    expect(core.effectiveMaxHeat).toBe(1100);
  });

  it('AC-4: counts overlapping buildings against every Base Core in range', () => {
    const design: BaseDesignDocument = {
      schemaVersion: 1,
      name: 'Overlap Test',
      gridSize: { width: 64, height: 48 },
      baseCores: [
        { id: 'c1', label: 'Left', level: 1, x: 16, y: 20, floor: 0 },
        { id: 'c2', label: 'Right', level: 1, x: 24, y: 20, floor: 0 },
      ],
      buildings: [
        { id: 's1', buildingId: 'assembler', versionId: 'v1', x: 19, y: 19, floor: 0, rotation: 0 }, // 150 heat
      ],
      rails: [],
    };

    const res = simulateThermal(design, catalog);
    expect(res.cores[0].currentHeatLoad).toBe(150);
    expect(res.cores[1].currentHeatLoad).toBe(150);
    expect(res.cores[0].overlappingBuildingIds).toContain('s1');
    expect(res.cores[1].overlappingBuildingIds).toContain('s1');
  });

  it('AC-5: flags overheated cores (>100%) with remediation and detects unshielded buildings', () => {
    const design: BaseDesignDocument = {
      schemaVersion: 1,
      name: 'Overheat & Unshielded',
      gridSize: { width: 64, height: 48 },
      baseCores: [{ id: 'c1', label: 'Main', level: 1, x: 15, y: 15, floor: 0 }],
      buildings: [
        { id: 'p1', buildingId: 'facturer', versionId: 'v1', x: 11, y: 12, floor: 0, rotation: 0 }, // 500
        { id: 'p2', buildingId: 'facturer', versionId: 'v1', x: 15, y: 12, floor: 0, rotation: 0 }, // 500
        { id: 'p3', buildingId: 'pyro-forge', versionId: 'v2', x: 11, y: 16, floor: 0, rotation: 0 }, // 320 -> 1320 > 1000
        { id: 'far', buildingId: 'smelter', versionId: 'v1', x: 55, y: 40, floor: 0, rotation: 0 }, // unshielded
      ],
      rails: [],
    };

    const res = simulateThermal(design, catalog);
    expect(res.cores[0].status).toBe('overheated');
    expect(res.cores[0].utilizationPercent).toBe(132);
    expect(getSuggestedCoreRemediation(res.cores[0], catalog)).toContain('Overheated by +320');
    expect(res.unshieldedBuildingIds).toEqual(['far']);
  });
});
