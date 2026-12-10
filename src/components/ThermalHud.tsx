import React from 'react';
import { AlertTriangle, Flame, ShieldAlert } from 'lucide-react';
import { getSuggestedCoreRemediation } from '../engine/thermalEngine';
import type { GameCatalog } from '../types/catalog';
import type { SimulationMetrics } from '../types/simulation';
import { BuildingIcon } from './GameIcons';

interface ThermalHudProps {
  metrics: SimulationMetrics;
  catalog: GameCatalog;
  selectedCoreId: string | null;
  onSelectCore: (coreId: string) => void;
}

export const ThermalHud: React.FC<ThermalHudProps> = ({
  metrics,
  catalog,
  selectedCoreId,
  onSelectCore,
}) => {
  return (
    <section className="hud-section">
      <div className="section-title">
        <Flame size={15} />
        <span>Base Core Thermal Monitor ({metrics.cores.length})</span>
      </div>

      {metrics.unshieldedBuildingIds.length > 0 && (
        <div className="alert-banner critical">
          <ShieldAlert size={15} />
          <span>
            <strong>{metrics.unshieldedBuildingIds.length}</strong> building
            {metrics.unshieldedBuildingIds.length > 1 ? 's are' : ' is'} outside
            all Base Core radii (unshielded during Fire Waves).
          </span>
        </div>
      )}

      {metrics.cores.length === 0 ? (
        <div className="empty-state">
          No Base Cores placed. Select a Core Level in the palette to place one.
        </div>
      ) : (
        <div className="core-cards">
          {metrics.cores.map((core) => {
            const pctClamped = Math.min(100, core.utilizationPercent);
            const remediation = getSuggestedCoreRemediation(core, catalog);
            const isSelected = selectedCoreId === core.coreId;

            return (
              <div
                key={core.coreId}
                className={`core-card status-${core.status} ${
                  isSelected ? 'selected' : ''
                }`}
                onClick={() => onSelectCore(core.coreId)}
              >
                <div className="core-card-header">
                  <div className="core-card-title">
                    <BuildingIcon buildingId="base-core" size={16} />
                    <strong>{core.label}</strong>
                    <span className="level-pill">Lv.{core.level}</span>
                  </div>
                  <span className={`status-badge status-${core.status}`}>
                    {core.status.toUpperCase()}
                  </span>
                </div>

                <div className="heat-numbers">
                  <span>
                    {core.currentHeatLoad.toLocaleString()} /{' '}
                    {core.effectiveMaxHeat.toLocaleString()} Heat
                  </span>
                  <strong>{core.utilizationPercent.toFixed(1)}%</strong>
                </div>

                <div className="progress-track">
                  <div
                    className={`progress-fill status-${core.status}`}
                    style={{ width: `${pctClamped}%` }}
                  />
                </div>

                <div className="core-submeta">
                  <span>Base: {core.baseCoolingCapacity.toLocaleString()}</span>
                  {core.amplifierCoolingBonus > 0 && (
                    <span className="cool-text">
                      +{core.amplifierCoolingBonus} Amp
                    </span>
                  )}
                  <span>{core.coveredBuildingIds.length} bldgs</span>
                </div>

                {core.overlappingBuildingIds.length > 0 && (
                  <div className="overlap-warn">
                    <AlertTriangle size={12} />
                    <span>
                      {core.overlappingBuildingIds.length} overlapping building
                      {core.overlappingBuildingIds.length > 1 ? 's' : ''} (heat
                      counted on multiple cores!)
                    </span>
                  </div>
                )}

                {remediation && (
                  <div className={`remediation-note status-${core.status}`}>
                    {remediation}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
