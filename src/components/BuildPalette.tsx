import React, { useMemo, useState } from 'react';
import { Cpu, Flame, GitBranch, Layers, Search } from 'lucide-react';
import type { BuildingCategory, GameCatalog } from '../types/catalog';
import { BuildingIcon } from './GameIcons';

export type ActiveTool =
  | { kind: 'select' }
  | { kind: 'core'; level: number }
  | { kind: 'building'; buildingId: string; versionId: string }
  | { kind: 'rail'; railId: string };

interface BuildPaletteProps {
  catalog: GameCatalog;
  activeTool: ActiveTool;
  onSelectTool: (tool: ActiveTool) => void;
}

const CATEGORY_LABELS: Record<BuildingCategory, string> = {
  extraction: 'Extraction',
  refining: 'Refining',
  manufacturing: 'Manufacturing',
  power: 'Power',
  thermal: 'Thermal & Cooling',
  storage: 'Storage',
  logistics: 'Logistics',
  defense: 'Defense',
  structural: 'Structural',
};

export const BuildPalette: React.FC<BuildPaletteProps> = ({
  catalog,
  activeTool,
  onSelectTool,
}) => {
  const [tab, setTab] = useState<'cores' | 'buildings' | 'rails'>('buildings');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [versionByBuilding, setVersionByBuilding] = useState<Record<string, string>>({});

  const filteredBuildings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.buildings.filter((b) => {
      if (selectedCategory !== 'all' && b.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        b.versions.some((v) => v.label.toLowerCase().includes(q))
      );
    });
  }, [catalog.buildings, search, selectedCategory]);

  const categories = useMemo(() => {
    const present = new Set(catalog.buildings.map((b) => b.category));
    return Array.from(present);
  }, [catalog.buildings]);

  return (
    <aside className="panel palette-panel">
      <div className="panel-header">
        <Layers size={16} />
        <span>Build Palette</span>
        <button
          type="button"
          className={`btn-chip ${activeTool.kind === 'select' ? 'active' : ''}`}
          onClick={() => onSelectTool({ kind: 'select' })}
        >
          Select (Esc)
        </button>
      </div>

      <div className="tab-row">
        <button
          type="button"
          className={`tab-btn ${tab === 'cores' ? 'active' : ''}`}
          onClick={() => setTab('cores')}
        >
          <Flame size={14} /> Cores
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'buildings' ? 'active' : ''}`}
          onClick={() => setTab('buildings')}
        >
          <Cpu size={14} /> Buildings
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'rails' ? 'active' : ''}`}
          onClick={() => setTab('rails')}
        >
          <GitBranch size={14} /> Rails
        </button>
      </div>

      {tab === 'cores' && (
        <div className="palette-list">
          <div className="hint-text">
            Click on the grid to place a Base Core. Place multiple cores of any level to expand cooling &amp; coverage.
          </div>
          {catalog.baseCoreLevels.map((lvl) => {
            const isActive =
              activeTool.kind === 'core' && activeTool.level === lvl.level;
            return (
              <button
                key={lvl.level}
                type="button"
                className={`palette-card ${isActive ? 'active' : ''}`}
                onClick={() => onSelectTool({ kind: 'core', level: lvl.level })}
              >
                <div className="card-title-row">
                  <BuildingIcon buildingId="base-core" size={18} />
                  <strong>{lvl.label}</strong>
                </div>
                <div className="card-meta">
                  <span>Max Heat: {lvl.coolingCapacity.toLocaleString()}</span>
                  <span>Radius: {lvl.radius} tiles</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'buildings' && (
        <>
          <div className="filter-box">
            <div className="search-input-wrap">
              <Search size={14} />
              <input
                type="text"
                placeholder="Search buildings..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              <option value="all">All Categories ({catalog.buildings.length})</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat] ?? cat}
                </option>
              ))}
            </select>
          </div>

          <div className="palette-list">
            {filteredBuildings.map((b) => {
              const chosenVersionId =
                versionByBuilding[b.id] ?? b.versions[0]?.versionId ?? 'v1';
              const version =
                b.versions.find((v) => v.versionId === chosenVersionId) ??
                b.versions[0];
              const isActive =
                activeTool.kind === 'building' &&
                activeTool.buildingId === b.id &&
                activeTool.versionId === version.versionId;

              return (
                <div
                  key={b.id}
                  className={`palette-card building-card ${isActive ? 'active' : ''}`}
                  onClick={() =>
                    onSelectTool({
                      kind: 'building',
                      buildingId: b.id,
                      versionId: version.versionId,
                    })
                  }
                >
                  <div className="card-title-row">
                    <BuildingIcon buildingId={b.id} category={b.category} size={18} />
                    <strong>{b.name}</strong>
                    <span className="footprint-tag">
                      {(version.footprint ?? b.footprint).width}×
                      {(version.footprint ?? b.footprint).height}
                    </span>
                  </div>

                  {b.versions.length > 1 && (
                    <div
                      className="version-pills"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {b.versions.map((v) => (
                        <button
                          key={v.versionId}
                          type="button"
                          className={`ver-pill ${
                            v.versionId === version.versionId ? 'active' : ''
                          }`}
                          onClick={() => {
                            setVersionByBuilding((prev) => ({
                              ...prev,
                              [b.id]: v.versionId,
                            }));
                            onSelectTool({
                              kind: 'building',
                              buildingId: b.id,
                              versionId: v.versionId,
                            });
                          }}
                        >
                          {v.versionId.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="card-meta">
                    {version.coolingBonus ? (
                      <span className="cool-text">
                        +{version.coolingBonus} Cooling
                      </span>
                    ) : (
                      <span>Heat: {version.heatLoad}</span>
                    )}
                    <span>
                      {version.powerMW >= 0
                        ? `+${version.powerMW} MW`
                        : `${version.powerMW} MW`}
                    </span>
                    {version.speedMultiplier !== 1 && (
                      <span className="speed-text">
                        {version.speedMultiplier}× spd
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {tab === 'rails' && (
        <div className="palette-list">
          <div className="hint-text">
            Select a rail tier, then click a source building and a destination building on the grid to connect them.
          </div>
          {catalog.rails.map((rail) => {
            const isActive =
              activeTool.kind === 'rail' && activeTool.railId === rail.id;
            const totalCap = rail.speedPerMinute * rail.lanes;
            return (
              <button
                key={rail.id}
                type="button"
                className={`palette-card ${isActive ? 'active' : ''}`}
                onClick={() => onSelectTool({ kind: 'rail', railId: rail.id })}
              >
                <div className="card-title-row">
                  <span
                    className="dot"
                    style={{ backgroundColor: rail.color ?? '#38bdf8' }}
                  />
                  <strong>{rail.label}</strong>
                </div>
                <div className="card-meta">
                  <span>{rail.speedPerMinute}/min per lane</span>
                  <span>
                    {rail.lanes} lane{rail.lanes > 1 ? 's' : ''} ({totalCap}/min)
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </aside>
  );
};
