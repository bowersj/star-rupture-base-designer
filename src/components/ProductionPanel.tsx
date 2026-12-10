import React from 'react';
import { Activity, AlertCircle, ArrowUpCircle, Zap } from 'lucide-react';
import { getSuggestedRailUpgrade } from '../engine/railEngine';
import type { GameCatalog } from '../types/catalog';
import type { SimulationMetrics } from '../types/simulation';
import { ItemIcon } from './GameIcons';

interface ProductionPanelProps {
  metrics: SimulationMetrics;
  catalog: GameCatalog;
  onUpgradeRail: (placedRailId: string, nextRailId: string) => void;
  onSelectRail: (placedRailId: string) => void;
}

export const ProductionPanel: React.FC<ProductionPanelProps> = ({
  metrics,
  catalog,
  onUpgradeRail,
  onSelectRail,
}) => {
  const itemMap = new Map(catalog.items.map((i) => [i.id, i]));
  const railLabels = new Map(catalog.rails.map((r) => [r.id, r.label]));

  const bottlenecks = metrics.rails.filter((r) => r.status === 'bottleneck');

  return (
    <section className="hud-section">
      <div className="section-title">
        <Zap size={15} />
        <span>Power Grid</span>
      </div>
      <div className="power-summary">
        <div>
          <span className="label">Gen</span>
          <strong className="pos-text">+{metrics.power.generatedMW} MW</strong>
        </div>
        <div>
          <span className="label">Use</span>
          <strong className="neg-text">-{metrics.power.consumedMW} MW</strong>
        </div>
        <div>
          <span className="label">Net</span>
          <strong className={metrics.power.netMW >= 0 ? 'pos-text' : 'neg-text'}>
            {metrics.power.netMW >= 0 ? '+' : ''}
            {metrics.power.netMW} MW
          </strong>
        </div>
      </div>

      <div className="section-title" style={{ marginTop: 12 }}>
        <Activity size={15} />
        <span>Production Balance (items/min)</span>
      </div>

      {metrics.production.items.length === 0 ? (
        <div className="empty-state">
          Assign recipes to placed buildings to see live production numbers.
        </div>
      ) : (
        <table className="prod-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Prod</th>
              <th>Cons</th>
              <th>Net</th>
            </tr>
          </thead>
          <tbody>
            {metrics.production.items.map((row) => {
              const item = itemMap.get(row.itemId);
              return (
                <tr key={row.itemId} className={row.netPerMin < 0 ? 'deficit-row' : ''}>
                  <td>
                    <span className="prod-item-cell">
                      <ItemIcon itemId={row.itemId} category={item?.category} size={15} />
                      <span>{item?.name ?? row.itemId}</span>
                    </span>
                  </td>
                  <td>{row.producedPerMin}</td>
                  <td>{row.consumedPerMin}</td>
                  <td className={row.netPerMin < 0 ? 'neg-text' : 'pos-text'}>
                    {row.netPerMin > 0 ? '+' : ''}
                    {row.netPerMin}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <div className="section-title" style={{ marginTop: 12 }}>
        <AlertCircle size={15} />
        <span>
          Rail Speed &amp; Bottlenecks ({bottlenecks.length} alert
          {bottlenecks.length === 1 ? '' : 's'})
        </span>
      </div>

      {metrics.rails.length === 0 ? (
        <div className="empty-state">No rails connected yet.</div>
      ) : (
        <div className="rail-list">
          {metrics.rails.map((r) => {
            const upgrade = getSuggestedRailUpgrade(r, catalog);
            return (
              <div
                key={r.placedRailId}
                className={`rail-row status-${r.status}`}
                onClick={() => onSelectRail(r.placedRailId)}
              >
                <div className="rail-row-top">
                  <strong>{railLabels.get(r.railId) ?? r.railId}</strong>
                  <span className={`status-badge status-${r.status}`}>
                    {r.requiredItemsPerMin} / {r.maxCapacityPerMin}/m
                  </span>
                </div>
                {r.status === 'bottleneck' && upgrade && (
                  <button
                    type="button"
                    className="btn-upgrade"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpgradeRail(r.placedRailId, upgrade.id);
                    }}
                  >
                    <ArrowUpCircle size={13} /> Upgrade to {upgrade.label}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
