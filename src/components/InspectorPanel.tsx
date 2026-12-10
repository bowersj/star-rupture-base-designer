import React from 'react';
import {
  ArrowLeftRight,
  Crosshair,
  Network,
  RotateCw,
  Sliders,
  Trash2,
} from 'lucide-react';
import type { GameCatalog } from '../types/catalog';
import type {
  PlacedBaseCore,
  PlacedBuilding,
  PlacedRail,
} from '../types/design';
import type { SimulationMetrics } from '../types/simulation';
import { BuildingIcon, ItemIcon } from './GameIcons';

export type Selection =
  | { kind: 'core'; id: string }
  | { kind: 'building'; id: string }
  | { kind: 'rail'; id: string }
  | null;

interface InspectorPanelProps {
  selection: Selection;
  catalog: GameCatalog;
  metrics: SimulationMetrics;
  cores: PlacedBaseCore[];
  buildings: PlacedBuilding[];
  rails: PlacedRail[];
  onUpdateCore: (id: string, patch: Partial<PlacedBaseCore>) => void;
  onDeleteCore: (id: string) => void;
  onUpdateBuilding: (id: string, patch: Partial<PlacedBuilding>) => void;
  onRotateBuilding: (id: string) => void;
  onDeleteBuilding: (id: string) => void;
  onUpdateRail: (id: string, patch: Partial<PlacedRail>) => void;
  onReverseRail: (id: string) => void;
  onDeleteRail: (id: string) => void;
  onFocusPoint: (x: number, y: number, floor: number) => void;
  onOpenItemGraph?: (itemId: string) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  selection,
  catalog,
  metrics,
  cores,
  buildings,
  rails,
  onUpdateCore,
  onDeleteCore,
  onUpdateBuilding,
  onRotateBuilding,
  onDeleteBuilding,
  onUpdateRail,
  onReverseRail,
  onDeleteRail,
  onFocusPoint,
  onOpenItemGraph,
}) => {
  if (!selection) {
    return (
      <section className="hud-section inspector-empty">
        <div className="section-title">
          <Sliders size={15} />
          <span>Inspector</span>
        </div>
        <div className="empty-state">
          Click any Base Core, Building, or Rail on the grid to inspect, upgrade version/level, or assign recipes.
        </div>
      </section>
    );
  }

  if (selection.kind === 'core') {
    const core = cores.find((c) => c.id === selection.id);
    if (!core) return null;
    const coreMetric = metrics.cores.find((c) => c.coreId === core.id);

    return (
      <section className="hud-section">
        <div className="section-title">
          <BuildingIcon buildingId="base-core" size={17} />
          <span>Base Core Inspector</span>
          <div className="btn-group">
            <button
              type="button"
              className="btn-icon"
              title="Recenter view on this Base Core"
              onClick={() => onFocusPoint(core.x + 0.5, core.y + 0.5, core.floor)}
            >
              <Crosshair size={14} />
            </button>
            <button
              type="button"
              className="btn-danger-icon"
              title="Delete Core"
              onClick={() => onDeleteCore(core.id)}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>

        <label className="field">
          <span>Core Name</span>
          <input
            type="text"
            value={core.label}
            onChange={(e) => onUpdateCore(core.id, { label: e.target.value })}
          />
        </label>

        <label className="field">
          <span>Base Core Level</span>
          <select
            value={core.level}
            onChange={(e) =>
              onUpdateCore(core.id, { level: Number(e.target.value) })
            }
          >
            {catalog.baseCoreLevels.map((lvl) => (
              <option key={lvl.level} value={lvl.level}>
                {lvl.label} — {lvl.coolingCapacity.toLocaleString()} Heat (r={lvl.radius})
              </option>
            ))}
          </select>
        </label>

        <div className="coord-grid">
          <label className="field">
            <span>X</span>
            <input
              type="number"
              value={core.x}
              onChange={(e) =>
                onUpdateCore(core.id, { x: Math.trunc(Number(e.target.value) || 0) })
              }
            />
          </label>
          <label className="field">
            <span>Y</span>
            <input
              type="number"
              value={core.y}
              onChange={(e) =>
                onUpdateCore(core.id, { y: Math.trunc(Number(e.target.value) || 0) })
              }
            />
          </label>
          <label className="field">
            <span>Floor</span>
            <input
              type="number"
              min={0}
              max={3}
              value={core.floor}
              onChange={(e) =>
                onUpdateCore(core.id, {
                  floor: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                })
              }
            />
          </label>
        </div>

        {coreMetric && (
          <div className="inspector-stats">
            <div>Position: ({core.x}, {core.y}) · Floor {core.floor}</div>
            <div>
              Heat: {coreMetric.currentHeatLoad.toLocaleString()} /{' '}
              {coreMetric.effectiveMaxHeat.toLocaleString()} (
              {coreMetric.utilizationPercent.toFixed(1)}%)
            </div>
          </div>
        )}
      </section>
    );
  }

  if (selection.kind === 'building') {
    const placed = buildings.find((b) => b.id === selection.id);
    if (!placed) return null;
    const def = catalog.buildings.find((b) => b.id === placed.buildingId);
    if (!def) return null;
    const version =
      def.versions.find((v) => v.versionId === placed.versionId) ??
      def.versions[0];
    const compatibleRecipes = catalog.recipes.filter((r) =>
      r.buildingIds.includes(def.id)
    );
    const rate = metrics.production.buildingRates.find(
      (r) => r.placedBuildingId === placed.id
    );

    const itemMap = new Map(catalog.items.map((i) => [i.id, i]));
    const activeRecipe = compatibleRecipes.find((r) => r.id === placed.recipeId) ?? null;
    const activeOutputItemId = activeRecipe?.outputs[0]?.itemId ?? null;

    return (
      <section className="hud-section">
        <div className="section-title">
          <BuildingIcon buildingId={def.id} category={def.category} size={18} />
          <span>{def.name}</span>
          <div className="btn-group">
            <button
              type="button"
              className="btn-icon"
              title="Recenter view on this Building"
              onClick={() => onFocusPoint(placed.x + 1.5, placed.y + 1.5, placed.floor)}
            >
              <Crosshair size={14} />
            </button>
            <button
              type="button"
              className="btn-icon"
              title="Rotate 90°"
              onClick={() => onRotateBuilding(placed.id)}
            >
              <RotateCw size={14} />
            </button>
            <button
              type="button"
              className="btn-danger-icon"
              title="Delete Building"
              onClick={() => onDeleteBuilding(placed.id)}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>

        <label className="field">
          <span>Building Version</span>
          <select
            value={placed.versionId}
            onChange={(e) =>
              onUpdateBuilding(placed.id, { versionId: e.target.value })
            }
          >
            {def.versions.map((v) => (
              <option key={v.versionId} value={v.versionId}>
                {v.label} (Heat {v.heatLoad}, {v.speedMultiplier}×)
              </option>
            ))}
          </select>
        </label>

        {compatibleRecipes.length > 0 && (
          <div className="field">
            <div className="craft-picker-header">
              <span>Crafted Item</span>
              {activeOutputItemId && onOpenItemGraph && (
                <button
                  type="button"
                  className="btn-chip"
                  onClick={() => onOpenItemGraph(activeOutputItemId)}
                  title="Open this item in the Dependency Graph"
                >
                  <Network size={12} /> Graph
                </button>
              )}
            </div>
            <div className="craft-picker-list" role="radiogroup" aria-label="Crafted Item">
              <button
                type="button"
                className={`craft-option ${!placed.recipeId ? 'active' : ''}`}
                onClick={() => onUpdateBuilding(placed.id, { recipeId: null })}
              >
                <span className="craft-option-idle">—</span>
                <span className="craft-option-body">
                  <strong>Idle (No Item)</strong>
                  <span className="craft-option-sub">Paused · 0/min</span>
                </span>
              </button>
              {compatibleRecipes.map((r) => {
                const primaryOut = r.outputs[0];
                const outItem = primaryOut ? itemMap.get(primaryOut.itemId) : null;
                const scaledOut = primaryOut
                  ? Math.round(primaryOut.perMinute * version.speedMultiplier * 100) / 100
                  : 0;
                const isSelected = placed.recipeId === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    className={`craft-option ${isSelected ? 'active' : ''}`}
                    onClick={() => onUpdateBuilding(placed.id, { recipeId: r.id })}
                  >
                    {primaryOut && (
                      <ItemIcon
                        itemId={primaryOut.itemId}
                        category={outItem?.category}
                        size={20}
                      />
                    )}
                    <span className="craft-option-body">
                      <span className="craft-option-top">
                        <strong>{outItem?.name ?? r.name}</strong>
                        <span className="craft-option-rate">+{scaledOut}/m</span>
                      </span>
                      <span className="craft-option-sub">
                        {r.inputs.length > 0
                          ? `Uses: ${r.inputs
                              .map((inp) => {
                                const inName =
                                  itemMap.get(inp.itemId)?.name ?? inp.itemId;
                                const scaledIn =
                                  Math.round(
                                    inp.perMinute * version.speedMultiplier * 100
                                  ) / 100;
                                return `${scaledIn}/m ${inName}`;
                              })
                              .join(' + ')}`
                          : 'Extraction · No inputs'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="coord-grid">
          <label className="field">
            <span>X</span>
            <input
              type="number"
              value={placed.x}
              onChange={(e) =>
                onUpdateBuilding(placed.id, {
                  x: Math.trunc(Number(e.target.value) || 0),
                })
              }
            />
          </label>
          <label className="field">
            <span>Y</span>
            <input
              type="number"
              value={placed.y}
              onChange={(e) =>
                onUpdateBuilding(placed.id, {
                  y: Math.trunc(Number(e.target.value) || 0),
                })
              }
            />
          </label>
          <label className="field">
            <span>Floor</span>
            <input
              type="number"
              min={0}
              max={3}
              value={placed.floor}
              onChange={(e) =>
                onUpdateBuilding(placed.id, {
                  floor: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                })
              }
            />
          </label>
        </div>

        <div className="inspector-stats">
          <div>
            Position: ({placed.x}, {placed.y}) · Floor {placed.floor} · Rot{' '}
            {placed.rotation}°
          </div>
          <div>
            Heat: {version.heatLoad}
            {version.coolingBonus ? ` | +${version.coolingBonus} Cooling` : ''} |
            Power: {version.powerMW} MW
          </div>
          {rate && (
            <div className="rate-breakdown">
              {rate.inputsPerMin.length > 0 && (
                <div className="rate-line">
                  <span>In:</span>
                  {rate.inputsPerMin.map((i) => {
                    const inpItem = itemMap.get(i.itemId);
                    return (
                      <span key={i.itemId} className="inline-item-pill">
                        <ItemIcon
                          itemId={i.itemId}
                          category={inpItem?.category}
                          size={14}
                        />
                        {i.perMinute}/m {inpItem?.name ?? i.itemId}
                      </span>
                    );
                  })}
                </div>
              )}
              <div className="rate-line">
                <span>Out:</span>
                {rate.outputsPerMin.map((o) => {
                  const outItem = itemMap.get(o.itemId);
                  return (
                    <span key={o.itemId} className="inline-item-pill">
                      <ItemIcon
                        itemId={o.itemId}
                        category={outItem?.category}
                        size={14}
                      />
                      {o.perMinute}/m {outItem?.name ?? o.itemId}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  if (selection.kind === 'rail') {
    const rail = rails.find((r) => r.id === selection.id);
    if (!rail) return null;
    const railMetric = metrics.rails.find((r) => r.placedRailId === rail.id);
    const fromBuilding = buildings.find((b) => b.id === rail.fromBuildingId);
    const toBuilding = buildings.find((b) => b.id === rail.toBuildingId);
    const fromDef = fromBuilding
      ? catalog.buildings.find((b) => b.id === fromBuilding.buildingId)
      : null;
    const toDef = toBuilding
      ? catalog.buildings.find((b) => b.id === toBuilding.buildingId)
      : null;
    const carriedItem = rail.itemId
      ? catalog.items.find((i) => i.id === rail.itemId)
      : null;

    return (
      <section className="hud-section">
        <div className="section-title">
          <Sliders size={15} />
          <span>Rail Inspector</span>
          <div className="btn-group">
            <button
              type="button"
              className="btn-icon"
              title="Reverse Rail Direction (R)"
              onClick={() => onReverseRail(rail.id)}
            >
              <ArrowLeftRight size={14} />
            </button>
            <button
              type="button"
              className="btn-danger-icon"
              title="Delete Rail"
              onClick={() => onDeleteRail(rail.id)}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>

        <label className="field">
          <span>Rail Version</span>
          <select
            value={rail.railId}
            onChange={(e) => onUpdateRail(rail.id, { railId: e.target.value })}
          >
            {catalog.rails.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label} ({r.speedPerMinute * r.lanes}/min)
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span className="inline-item-pill">
            <span>Carried Item</span>
            {carriedItem && (
              <ItemIcon
                itemId={carriedItem.id}
                category={carriedItem.category}
                size={15}
              />
            )}
          </span>
          <select
            value={rail.itemId ?? ''}
            onChange={(e) =>
              onUpdateRail(rail.id, { itemId: e.target.value || null })
            }
          >
            <option value="">Auto-detect from buildings</option>
            {catalog.items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Manual Flow Override (items/min)</span>
          <input
            type="number"
            min={0}
            placeholder="Auto"
            value={rail.flowOverridePerMin ?? ''}
            onChange={(e) =>
              onUpdateRail(rail.id, {
                flowOverridePerMin:
                  e.target.value === '' ? null : Number(e.target.value),
              })
            }
          />
        </label>

        {railMetric && (
          <div className="inspector-stats">
            {fromDef && toDef && (
              <div className="rail-endpoints-row">
                <span className="inline-item-pill">
                  <BuildingIcon
                    buildingId={fromDef.id}
                    category={fromDef.category}
                    size={15}
                  />
                  {fromDef.name}
                </span>
                <span>→</span>
                <span className="inline-item-pill">
                  <BuildingIcon
                    buildingId={toDef.id}
                    category={toDef.category}
                    size={15}
                  />
                  {toDef.name}
                </span>
              </div>
            )}
            <div>
              Load: {railMetric.requiredItemsPerMin} /{' '}
              {railMetric.maxCapacityPerMin} items/min (
              {railMetric.utilizationPercent.toFixed(1)}%)
            </div>
            <div>Status: {railMetric.status.toUpperCase()}</div>
          </div>
        )}
      </section>
    );
  }

  return null;
};
