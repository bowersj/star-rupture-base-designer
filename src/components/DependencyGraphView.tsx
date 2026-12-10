import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Crosshair,
  Filter,
  GitBranch,
  Layers,
  Maximize2,
  Network,
  RotateCcw,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  buildFullItemRelationshipGraph,
  filterCatalogItems,
  getDownstreamUsage,
  getItemLineage,
  getItemProductionDetails,
  isCraftableItem,
  resolveItemDependencies,
  type DependencyNode,
  type FullGraphNode,
} from '../engine/dependencyEngine';
import type { GameCatalog, ItemCategory } from '../types/catalog';
import {
  BuildingIcon,
  BuildingIconGlyph,
  ItemIcon,
  ItemIconGlyph,
} from './GameIcons';

interface DependencyGraphViewProps {
  catalog: GameCatalog;
  initialItemId?: string | null;
  onClose: () => void;
}

const CATEGORY_ORDER: Array<ItemCategory | 'all'> = [
  'all',
  'raw',
  'fluid',
  'refined',
  'component',
  'advanced',
  'consumable',
  'equipment',
];

const CATEGORY_LABELS: Record<ItemCategory | 'all', string> = {
  all: 'All',
  raw: 'Raw',
  fluid: 'Fluid',
  refined: 'Refined',
  component: 'Component',
  advanced: 'Advanced',
  consumable: 'Consumable',
  equipment: 'Equipment',
};

const CATEGORY_COLORS: Record<ItemCategory, string> = {
  raw: '#f59e0b',
  fluid: '#a855f7',
  refined: '#f97316',
  component: '#3b82f6',
  advanced: '#22d3ee',
  consumable: '#10b981',
  equipment: '#f43f5e',
};

const NODE_W = 228;
const NODE_H = 90;
const COL_GAP = 104;
const ROW_GAP = 24;

const WEB_NODE_W = 196;
const WEB_NODE_H = 72;
const WEB_COL_GAP = 86;
const WEB_ROW_GAP = 20;

function formatRate(val: number): string {
  if (Number.isInteger(val)) return String(val);
  return Number(val.toFixed(2)).toString();
}

function truncateText(text: string, maxLen: number): string {
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

interface PositionedNode<T> {
  node: T;
  x: number;
  y: number;
}

export const DependencyGraphView: React.FC<DependencyGraphViewProps> = ({
  catalog,
  initialItemId,
  onClose,
}) => {
  const defaultItemId = useMemo(() => {
    if (initialItemId && catalog.items.some((i) => i.id === initialItemId)) {
      return initialItemId;
    }
    const preferred =
      catalog.items.find((i) => i.id === 'reinforced-housing') ??
      catalog.items.find((i) => i.category === 'advanced') ??
      catalog.items[0];
    return preferred?.id ?? '';
  }, [catalog.items, initialItemId]);

  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [selectedItemId, setSelectedItemId] = useState<string>(defaultItemId);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ItemCategory | 'all'>('all');
  const [workstationFilter, setWorkstationFilter] = useState<string>('all');
  const [craftableOnly, setCraftableOnly] = useState(false);
  const [customRateInput, setCustomRateInput] = useState<string>('');
  const [recipeOverrides, setRecipeOverrides] = useState<Record<string, string>>({});
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);

  // Sync if caller opens graph focused on a specific item
  useEffect(() => {
    if (initialItemId && catalog.items.some((i) => i.id === initialItemId)) {
      setSelectedItemId(initialItemId);
      setViewMode('single');
      setCustomRateInput('');
    }
  }, [catalog.items, initialItemId]);

  // Pan & zoom state
  const canvasRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const [zoom, setZoom] = useState(1);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  // Ensure selectedItemId remains valid when a custom catalog is loaded
  useEffect(() => {
    if (
      catalog.items.length > 0 &&
      !catalog.items.some((i) => i.id === selectedItemId)
    ) {
      setSelectedItemId(defaultItemId);
      setCustomRateInput('');
      setRecipeOverrides({});
    }
  }, [catalog.items, defaultItemId, selectedItemId]);

  const productionWorkstations = useMemo(() => {
    const usedIds = new Set<string>();
    for (const r of catalog.recipes) {
      for (const bId of r.buildingIds) usedIds.add(bId);
    }
    return catalog.buildings.filter((b) => usedIds.has(b.id));
  }, [catalog.buildings, catalog.recipes]);

  const filteredItems = useMemo(
    () =>
      filterCatalogItems(catalog, {
        query: searchQuery,
        category: categoryFilter,
        craftableOnly,
        buildingId: workstationFilter,
      }),
    [catalog, searchQuery, categoryFilter, craftableOnly, workstationFilter]
  );

  const filteredItemIdSet = useMemo(
    () => new Set(filteredItems.map((i) => i.id)),
    [filteredItems]
  );

  const parsedTargetRate = useMemo(() => {
    if (!customRateInput.trim()) return undefined;
    const n = Number(customRateInput);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }, [customRateInput]);

  const graph = useMemo(() => {
    if (!selectedItemId) return null;
    return resolveItemDependencies(catalog, selectedItemId, {
      targetRatePerMin: parsedTargetRate,
      recipeOverrides,
    });
  }, [catalog, selectedItemId, parsedTargetRate, recipeOverrides]);

  const fullGraph = useMemo(
    () => buildFullItemRelationshipGraph(catalog),
    [catalog]
  );

  const activeWebFocusId = hoveredItemId ?? selectedItemId;
  const webLineage = useMemo(
    () =>
      activeWebFocusId
        ? getItemLineage(fullGraph, activeWebFocusId)
        : { ancestors: new Set<string>(), descendants: new Set<string>() },
    [fullGraph, activeWebFocusId]
  );

  const downstreamUsage = useMemo(
    () => (selectedItemId ? getDownstreamUsage(catalog, selectedItemId) : []),
    [catalog, selectedItemId]
  );

  const hoveredItemDetails = useMemo(
    () => (hoveredItemId ? getItemProductionDetails(catalog, hoveredItemId) : null),
    [catalog, hoveredItemId]
  );

  // Single-item layered layout
  const singleLayout = useMemo(() => {
    if (!graph) {
      return {
        positions: new Map<string, PositionedNode<DependencyNode>>(),
        bounds: { minX: 0, minY: 0, maxX: NODE_W, maxY: NODE_H },
      };
    }

    const columns = new Map<number, DependencyNode[]>();
    for (const node of graph.nodes) {
      const col = graph.maxDepth - node.depth;
      const list = columns.get(col) ?? [];
      list.push(node);
      columns.set(col, list);
    }

    const positions = new Map<string, PositionedNode<DependencyNode>>();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const [col, colNodes] of columns.entries()) {
      colNodes.sort((a, b) => a.name.localeCompare(b.name));
      const totalHeight =
        colNodes.length * NODE_H + Math.max(0, colNodes.length - 1) * ROW_GAP;
      const startY = -totalHeight / 2;
      const x = col * (NODE_W + COL_GAP);

      colNodes.forEach((node, idx) => {
        const y = startY + idx * (NODE_H + ROW_GAP);
        positions.set(node.itemId, { node, x, y });
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x + NODE_W > maxX) maxX = x + NODE_W;
        if (y + NODE_H > maxY) maxY = y + NODE_H;
      });
    }

    if (!Number.isFinite(minX)) {
      minX = 0;
      minY = 0;
      maxX = NODE_W;
      maxY = NODE_H;
    }

    return {
      positions,
      bounds: { minX, minY, maxX, maxY },
    };
  }, [graph]);

  // Full-web topological tier layout
  const fullLayout = useMemo(() => {
    const columns = new Map<number, FullGraphNode[]>();
    for (const node of fullGraph.nodes) {
      const list = columns.get(node.tier) ?? [];
      list.push(node);
      columns.set(node.tier, list);
    }

    const positions = new Map<string, PositionedNode<FullGraphNode>>();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const [tier, colNodes] of columns.entries()) {
      colNodes.sort((a, b) => a.name.localeCompare(b.name));
      const totalHeight =
        colNodes.length * WEB_NODE_H +
        Math.max(0, colNodes.length - 1) * WEB_ROW_GAP;
      const startY = -totalHeight / 2;
      const x = tier * (WEB_NODE_W + WEB_COL_GAP);

      colNodes.forEach((node, idx) => {
        const y = startY + idx * (WEB_NODE_H + WEB_ROW_GAP);
        positions.set(node.itemId, { node, x, y });
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x + WEB_NODE_W > maxX) maxX = x + WEB_NODE_W;
        if (y + WEB_NODE_H > maxY) maxY = y + WEB_NODE_H;
      });
    }

    if (!Number.isFinite(minX)) {
      minX = 0;
      minY = 0;
      maxX = WEB_NODE_W;
      maxY = WEB_NODE_H;
    }

    return {
      positions,
      bounds: { minX, minY, maxX, maxY },
    };
  }, [fullGraph]);

  const activeBounds = viewMode === 'single' ? singleLayout.bounds : fullLayout.bounds;

  const fitToView = useCallback(() => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 48;
    const graphW = Math.max(1, activeBounds.maxX - activeBounds.minX);
    const graphH = Math.max(1, activeBounds.maxY - activeBounds.minY);
    const availW = Math.max(120, rect.width - pad * 2);
    const availH = Math.max(120, rect.height - pad * 2);

    const nextZoom = Math.min(
      1.15,
      Math.max(0.28, Math.min(availW / graphW, availH / graphH))
    );
    const centerX = (activeBounds.minX + activeBounds.maxX) / 2;
    const centerY = (activeBounds.minY + activeBounds.maxY) / 2;

    setZoom(nextZoom);
    setPan({
      x: rect.width / 2 - centerX * nextZoom,
      y: rect.height / 2 - centerY * nextZoom,
    });
  }, [activeBounds]);

  useEffect(() => {
    const timer = window.setTimeout(fitToView, 0);
    return () => window.clearTimeout(timer);
  }, [fitToView, selectedItemId, viewMode]);

  const handleSelectItem = (itemId: string) => {
    setSelectedItemId(itemId);
    setCustomRateInput('');
  };

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = el.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;
      const prevZoom = zoomRef.current;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextZoom = Math.min(2.2, Math.max(0.22, prevZoom * factor));
      if (nextZoom === prevZoom) return;
      const scaleRatio = nextZoom / prevZoom;
      zoomRef.current = nextZoom;
      setZoom(nextZoom);
      setPan((prev) => ({
        x: pointerX - (pointerX - prev.x) * scaleRatio,
        y: pointerY - (pointerY - prev.y) * scaleRatio,
      }));
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-dep-node="true"]')) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = canvasRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      setHoverPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan({
      x: dragRef.current.origPanX + dx,
      y: dragRef.current.origPanY + dy,
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    categoryFilter !== 'all' ||
    workstationFilter !== 'all' ||
    craftableOnly;

  const selectedItemDef = catalog.items.find((i) => i.id === selectedItemId);

  const multiRecipeNodes = useMemo(
    () => (graph ? graph.nodes.filter((n) => n.availableRecipes.length > 1) : []),
    [graph]
  );

  return (
    <section className="dep-explorer" aria-label="Item Dependency Graph Explorer">
      {/* Left Sidebar: Search & Filterable Item Catalog */}
      <aside className="dep-sidebar">
        <div className="dep-sidebar-header">
          <div className="dep-sidebar-title">
            <GitBranch size={15} />
            <span>Item Catalog</span>
            <span className="dep-count-badge">
              {filteredItems.length} / {catalog.items.length}
            </span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              className="btn-chip"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('all');
                setWorkstationFilter('all');
                setCraftableOnly(false);
              }}
              title="Clear all search and category filters"
            >
              <RotateCcw size={12} /> Reset
            </button>
          )}
        </div>

        <div className="dep-search-box">
          <Search size={14} className="dep-search-icon" />
          <input
            type="text"
            className="dep-search-input"
            placeholder="Search items, recipes, buildings..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search items"
          />
          {searchQuery && (
            <button
              type="button"
              className="dep-search-clear"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="dep-filter-bar" role="group" aria-label="Category filter">
          {CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`dep-cat-pill ${categoryFilter === cat ? 'active' : ''}`}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat !== 'all' && (
                <span
                  className="dep-cat-dot"
                  style={{ backgroundColor: CATEGORY_COLORS[cat] }}
                />
              )}
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="dep-workstation-filter">
          <select
            value={workstationFilter}
            onChange={(e) => setWorkstationFilter(e.target.value)}
            aria-label="Filter by workstation"
          >
            <option value="all">All Workstations</option>
            {productionWorkstations.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <label className="dep-toggle-row">
          <input
            type="checkbox"
            checked={craftableOnly}
            onChange={(e) => setCraftableOnly(e.target.checked)}
          />
          <Filter size={12} />
          <span>Craftable items only</span>
        </label>

        <div className="dep-item-list">
          {filteredItems.length === 0 ? (
            <div className="dep-empty-list">
              No items match the current search and filters.
            </div>
          ) : (
            filteredItems.map((item) => {
              const craftable = isCraftableItem(catalog, item.id);
              const isSelected = item.id === selectedItemId;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`dep-item-row ${isSelected ? 'selected' : ''}`}
                  onClick={() => handleSelectItem(item.id)}
                >
                  <ItemIcon itemId={item.id} category={item.category} size={18} />
                  <span className="dep-item-name">{item.name}</span>
                  <span className="dep-item-meta">
                    {craftable ? CATEGORY_LABELS[item.category] : 'Base'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Center Stage: Interactive Layered Dependency Graph */}
      <div className="dep-stage">
        <div className="dep-stage-header">
          <div className="dep-target-heading">
            <div className="dep-mode-switch" role="group" aria-label="Graph View Mode">
              <button
                type="button"
                className={`btn-chip ${viewMode === 'single' ? 'active' : ''}`}
                onClick={() => setViewMode('single')}
                title="View focused rate-scaled dependency tree for one item"
              >
                <GitBranch size={13} /> Single Item
              </button>
              <button
                type="button"
                className={`btn-chip ${viewMode === 'all' ? 'active' : ''}`}
                onClick={() => setViewMode('all')}
                title="View every catalog item and how they relate to each other"
              >
                <Network size={13} /> All Items ({fullGraph.nodes.length})
              </button>
            </div>

            {viewMode === 'single' && selectedItemDef && (
              <>
                <ItemIcon
                  itemId={selectedItemDef.id}
                  category={selectedItemDef.category}
                  size={20}
                />
                <h2>{selectedItemDef.name}</h2>
                <span className="dep-pill-tag">
                  {CATEGORY_LABELS[selectedItemDef.category]}
                </span>
                {graph && (
                  <span className="dep-pill-tag subtle">
                    {graph.nodes.length} nodes · {graph.rawResources.length} raw
                  </span>
                )}
                {graph?.hasCycles && (
                  <span className="dep-pill-tag warn">Cycle detected</span>
                )}
              </>
            )}

            {viewMode === 'all' && (
              <>
                <h2>All Item Relationships</h2>
                <span className="dep-pill-tag subtle">
                  {fullGraph.nodes.length} items · {fullGraph.edges.length} links
                </span>
                {selectedItemDef && (
                  <button
                    type="button"
                    className="btn-chip"
                    onClick={() => setViewMode('single')}
                    title={`Open focused rate-scaled tree for ${selectedItemDef.name}`}
                  >
                    Focus {selectedItemDef.name}
                  </button>
                )}
              </>
            )}
          </div>

          <div className="dep-stage-controls">
            {viewMode === 'single' && graph && (
              <label className="dep-rate-control">
                <span>Target</span>
                <input
                  type="number"
                  min={0.1}
                  step="any"
                  className="dep-rate-input"
                  value={customRateInput}
                  placeholder={String(graph.defaultRatePerMin)}
                  onChange={(e) => setCustomRateInput(e.target.value)}
                  aria-label="Target output rate per minute"
                />
                <span>/min</span>
              </label>
            )}

            <div className="dep-zoom-group">
              <button
                type="button"
                className="btn-chip"
                onClick={() => setZoom((z) => Math.max(0.22, z / 1.18))}
                title="Zoom Out"
              >
                <ZoomOut size={13} />
              </button>
              <span className="dep-zoom-label">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                className="btn-chip"
                onClick={() => setZoom((z) => Math.min(2.2, z * 1.18))}
                title="Zoom In"
              >
                <ZoomIn size={13} />
              </button>
              <button
                type="button"
                className="btn-chip"
                onClick={fitToView}
                title="Fit Graph to View"
              >
                <Maximize2 size={13} /> Fit
              </button>
            </div>

            <button
              type="button"
              className="btn-action"
              onClick={onClose}
              title="Return to Base Designer (Esc)"
            >
              <X size={14} /> Designer
            </button>
          </div>
        </div>

        <div
          ref={canvasRef}
          className="dep-canvas-wrap"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            setHoveredItemId(null);
            setHoverPos(null);
          }}
        >
          <svg className="dep-svg" width="100%" height="100%">
            <defs>
              <marker
                id="dep-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
              </marker>
              <marker
                id="dep-arrow-active"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#22d3ee" />
              </marker>
              <marker
                id="dep-arrow-downstream"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#22c55e" />
              </marker>
              <marker
                id="dep-arrow-cycle"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
              </marker>
            </defs>

            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {/* SINGLE ITEM MODE */}
              {viewMode === 'single' && graph && (
                <>
                  {graph.edges.map((edge) => {
                    const fromPos = singleLayout.positions.get(edge.fromItemId);
                    const toPos = singleLayout.positions.get(edge.toItemId);
                    if (!fromPos || !toPos) return null;

                    const x1 = fromPos.x + NODE_W;
                    const y1 = fromPos.y + NODE_H / 2;
                    const x2 = toPos.x;
                    const y2 = toPos.y + NODE_H / 2;
                    const dx = Math.max(48, Math.abs(x2 - x1) * 0.45);
                    const pathD = edge.isCycle
                      ? `M ${x1} ${y1} C ${x1 + 60} ${y1 - 80}, ${x2 - 60} ${y2 - 80}, ${x2} ${y2}`
                      : `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

                    const isHighlighted =
                      hoveredItemId !== null &&
                      (edge.fromItemId === hoveredItemId ||
                        edge.toItemId === hoveredItemId);

                    const midX = (x1 + x2) / 2;
                    const midY = edge.isCycle ? Math.min(y1, y2) - 56 : (y1 + y2) / 2;
                    const labelText = edge.isCycle
                      ? `${formatRate(edge.requiredPerMin)}/m (cycle)`
                      : `${formatRate(edge.requiredPerMin)}/m`;

                    return (
                      <g key={edge.id} className="dep-edge-group">
                        <path
                          d={pathD}
                          fill="none"
                          stroke={
                            edge.isCycle
                              ? '#f59e0b'
                              : isHighlighted
                              ? '#22d3ee'
                              : '#475569'
                          }
                          strokeWidth={isHighlighted ? 2.4 : 1.75}
                          strokeDasharray={edge.isCycle ? '6 4' : undefined}
                          markerEnd={
                            edge.isCycle
                              ? 'url(#dep-arrow-cycle)'
                              : isHighlighted
                              ? 'url(#dep-arrow-active)'
                              : 'url(#dep-arrow)'
                          }
                        />
                        <rect
                          x={midX - 30}
                          y={midY - 10}
                          width={60}
                          height={20}
                          rx={10}
                          fill="#0f172a"
                          stroke={
                            edge.isCycle
                              ? '#f59e0b'
                              : isHighlighted
                              ? '#22d3ee'
                              : 'rgba(148,163,184,0.3)'
                          }
                          strokeWidth={1}
                        />
                        <text
                          x={midX}
                          y={midY + 4}
                          textAnchor="middle"
                          fontSize={10.5}
                          fontWeight={600}
                          fill={
                            edge.isCycle
                              ? '#fbbf24'
                              : isHighlighted
                              ? '#22d3ee'
                              : '#cbd5e1'
                          }
                        >
                          {labelText}
                        </text>
                      </g>
                    );
                  })}

                  {graph.nodes.map((node) => {
                    const pos = singleLayout.positions.get(node.itemId);
                    if (!pos) return null;
                    const catColor = CATEGORY_COLORS[node.category];
                    const isTarget = node.itemId === graph.targetItemId;
                    const isHovered = hoveredItemId === node.itemId;
                    const primaryBuildingId = node.buildingIds[0];
                    const primaryBuilding = node.buildingNames[0] ?? 'World / Uncrafted';

                    return (
                      <g
                        key={node.itemId}
                        data-dep-node="true"
                        transform={`translate(${pos.x}, ${pos.y})`}
                        className="dep-node-card"
                        onMouseEnter={() => setHoveredItemId(node.itemId)}
                        onMouseLeave={() => setHoveredItemId(null)}
                        onClick={() => {
                          if (node.itemId !== selectedItemId) {
                            handleSelectItem(node.itemId);
                          }
                        }}
                        style={{ cursor: isTarget ? 'default' : 'pointer' }}
                      >
                        <rect
                          width={NODE_W}
                          height={NODE_H}
                          rx={8}
                          fill={isTarget ? '#13263d' : '#162036'}
                          stroke={
                            isTarget
                              ? '#22d3ee'
                              : isHovered
                              ? catColor
                              : 'rgba(148,163,184,0.26)'
                          }
                          strokeWidth={isTarget ? 2.2 : isHovered ? 1.8 : 1.2}
                        />
                        <rect
                          x={0}
                          y={0}
                          width={6}
                          height={NODE_H}
                          rx={3}
                          fill={catColor}
                        />
                        <ItemIconGlyph
                          itemId={node.itemId}
                          category={node.category}
                          x={14}
                          y={11}
                          size={22}
                        />
                        <text
                          x={42}
                          y={26}
                          fontSize={12.5}
                          fontWeight={700}
                          fill="#f8fafc"
                        >
                          {truncateText(node.name, 19)}
                        </text>
                        <text
                          x={14}
                          y={49}
                          fontSize={12}
                          fontWeight={600}
                          fill="#22d3ee"
                        >
                          {formatRate(node.requiredPerMin)} / min
                        </text>
                        <text
                          x={NODE_W - 12}
                          y={49}
                          textAnchor="end"
                          fontSize={9.5}
                          fontWeight={700}
                          fill={catColor}
                        >
                          {node.isRaw
                            ? 'RAW BASE'
                            : CATEGORY_LABELS[node.category].toUpperCase()}
                        </text>
                        {primaryBuildingId && (
                          <BuildingIconGlyph
                            buildingId={primaryBuildingId}
                            x={14}
                            y={61}
                            size={16}
                          />
                        )}
                        <text
                          x={primaryBuildingId ? 35 : 14}
                          y={73}
                          fontSize={11}
                          fill="#94a3b8"
                        >
                          {node.buildingCount > 0
                            ? `${formatRate(node.buildingCount)}× ${truncateText(primaryBuilding, 18)}`
                            : truncateText(primaryBuilding, 24)}
                        </text>
                        <text
                          x={NODE_W - 12}
                          y={24}
                          textAnchor="end"
                          fontSize={9.5}
                          fill="#64748b"
                        >
                          {isTarget ? 'TARGET' : `T-${node.depth}`}
                        </text>
                      </g>
                    );
                  })}
                </>
              )}

              {/* ALL ITEMS (FULL WEB) MODE */}
              {viewMode === 'all' && (
                <>
                  {/* Tier Column Headers */}
                  {Array.from({ length: fullGraph.maxTier + 1 }, (_, tier) => {
                    const x = tier * (WEB_NODE_W + WEB_COL_GAP);
                    const y = fullLayout.bounds.minY - 30;
                    const label =
                      tier === 0 ? 'Tier 0 · Raw / Base' : `Tier ${tier}`;
                    return (
                      <text
                        key={tier}
                        x={x + WEB_NODE_W / 2}
                        y={y}
                        textAnchor="middle"
                        fontSize={11.5}
                        fontWeight={700}
                        fill="#64748b"
                      >
                        {label}
                      </text>
                    );
                  })}

                  {fullGraph.edges.map((edge) => {
                    const fromPos = fullLayout.positions.get(edge.fromItemId);
                    const toPos = fullLayout.positions.get(edge.toItemId);
                    if (!fromPos || !toPos) return null;

                    const x1 = fromPos.x + WEB_NODE_W;
                    const y1 = fromPos.y + WEB_NODE_H / 2;
                    const x2 = toPos.x;
                    const y2 = toPos.y + WEB_NODE_H / 2;
                    const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
                    const pathD = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

                    const isUpstreamEdge =
                      activeWebFocusId !== null &&
                      (edge.toItemId === activeWebFocusId ||
                        webLineage.ancestors.has(edge.toItemId)) &&
                      webLineage.ancestors.has(edge.fromItemId);

                    const isDownstreamEdge =
                      activeWebFocusId !== null &&
                      (edge.fromItemId === activeWebFocusId ||
                        webLineage.descendants.has(edge.fromItemId)) &&
                      webLineage.descendants.has(edge.toItemId);

                    const isDimmed =
                      activeWebFocusId !== null &&
                      !isUpstreamEdge &&
                      !isDownstreamEdge;

                    return (
                      <path
                        key={edge.id}
                        d={pathD}
                        fill="none"
                        stroke={
                          edge.isCycle
                            ? '#f59e0b'
                            : isUpstreamEdge
                            ? '#22d3ee'
                            : isDownstreamEdge
                            ? '#22c55e'
                            : '#334155'
                        }
                        strokeOpacity={isDimmed ? 0.16 : 0.9}
                        strokeWidth={
                          isUpstreamEdge || isDownstreamEdge ? 2.3 : 1.3
                        }
                        strokeDasharray={edge.isCycle ? '6 4' : undefined}
                        markerEnd={
                          edge.isCycle
                            ? 'url(#dep-arrow-cycle)'
                            : isUpstreamEdge
                            ? 'url(#dep-arrow-active)'
                            : isDownstreamEdge
                            ? 'url(#dep-arrow-downstream)'
                            : 'url(#dep-arrow)'
                        }
                      />
                    );
                  })}

                  {fullGraph.nodes.map((node) => {
                    const pos = fullLayout.positions.get(node.itemId);
                    if (!pos) return null;
                    const catColor = CATEGORY_COLORS[node.category];
                    const isFocused = node.itemId === activeWebFocusId;
                    const isAncestor = webLineage.ancestors.has(node.itemId);
                    const isDescendant = webLineage.descendants.has(node.itemId);
                    const matchesFilter =
                      !hasActiveFilters || filteredItemIdSet.has(node.itemId);
                    const isDimmed =
                      !matchesFilter ||
                      (activeWebFocusId !== null &&
                        !isFocused &&
                        !isAncestor &&
                        !isDescendant);

                    const primaryBuildingId = node.buildingIds[0];
                    const primaryBuilding = node.buildingNames[0] ?? 'Base / World';

                    return (
                      <g
                        key={node.itemId}
                        data-dep-node="true"
                        transform={`translate(${pos.x}, ${pos.y})`}
                        opacity={isDimmed ? 0.25 : 1}
                        onMouseEnter={() => setHoveredItemId(node.itemId)}
                        onMouseLeave={() => setHoveredItemId(null)}
                        onClick={() => handleSelectItem(node.itemId)}
                        onDoubleClick={() => {
                          handleSelectItem(node.itemId);
                          setViewMode('single');
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <rect
                          width={WEB_NODE_W}
                          height={WEB_NODE_H}
                          rx={8}
                          fill={isFocused ? '#13263d' : '#162036'}
                          stroke={
                            isFocused
                              ? '#ffffff'
                              : isAncestor
                              ? '#22d3ee'
                              : isDescendant
                              ? '#22c55e'
                              : 'rgba(148,163,184,0.26)'
                          }
                          strokeWidth={
                            isFocused
                              ? 2.2
                              : isAncestor || isDescendant
                              ? 1.8
                              : 1.1
                          }
                        />
                        <rect
                          x={0}
                          y={0}
                          width={5}
                          height={WEB_NODE_H}
                          rx={2.5}
                          fill={catColor}
                        />
                        <ItemIconGlyph
                          itemId={node.itemId}
                          category={node.category}
                          x={12}
                          y={11}
                          size={22}
                        />
                        <text
                          x={40}
                          y={26}
                          fontSize={12}
                          fontWeight={700}
                          fill="#f8fafc"
                        >
                          {truncateText(node.name, 18)}
                        </text>
                        {primaryBuildingId && (
                          <BuildingIconGlyph
                            buildingId={primaryBuildingId}
                            x={12}
                            y={44}
                            size={15}
                          />
                        )}
                        <text
                          x={primaryBuildingId ? 31 : 12}
                          y={55}
                          fontSize={10.5}
                          fill="#94a3b8"
                        >
                          {truncateText(primaryBuilding, 18)}
                        </text>
                        <text
                          x={WEB_NODE_W - 10}
                          y={55}
                          textAnchor="end"
                          fontSize={9.5}
                          fontWeight={700}
                          fill={
                            isAncestor
                              ? '#22d3ee'
                              : isDescendant
                              ? '#22c55e'
                              : catColor
                          }
                        >
                          {isFocused
                            ? 'FOCUS'
                            : isAncestor
                            ? 'INPUT'
                            : isDescendant
                            ? 'USED IN'
                            : CATEGORY_LABELS[node.category].toUpperCase()}
                        </text>
                      </g>
                    );
                  })}
                </>
              )}
            </g>
          </svg>

          {hoveredItemDetails && hoverPos && !dragRef.current && (() => {
            const el = canvasRef.current;
            const vw = el ? el.clientWidth : 900;
            const vh = el ? el.clientHeight : 600;
            const popupW = 310;
            const estH = 110 + hoveredItemDetails.recipes.length * 108;
            const left =
              hoverPos.x + 18 + popupW > vw
                ? Math.max(10, hoverPos.x - popupW - 14)
                : hoverPos.x + 18;
            const top = Math.min(
              Math.max(10, hoverPos.y + 14),
              Math.max(10, vh - Math.min(estH, vh - 20))
            );
            return (
              <div className="dep-hover-popup" style={{ left, top }}>
                <div className="dep-hover-header">
                  <ItemIcon
                    itemId={hoveredItemDetails.itemId}
                    category={hoveredItemDetails.category}
                    size={22}
                  />
                  <div className="dep-hover-title-group">
                    <strong>{hoveredItemDetails.name}</strong>
                    <span className="dep-hover-cat">
                      {CATEGORY_LABELS[hoveredItemDetails.category]}
                    </span>
                  </div>
                  {hoveredItemDetails.recipes.length > 1 && (
                    <span className="dep-pill-tag subtle">
                      {hoveredItemDetails.recipes.length} recipes
                    </span>
                  )}
                </div>

                {hoveredItemDetails.recipes.length === 0 ? (
                  <div className="dep-hover-empty">
                    World / uncrafted resource — no workstation recipe.
                  </div>
                ) : (
                  <div className="dep-hover-recipes">
                    {hoveredItemDetails.recipes.map((rec) => (
                      <div key={rec.recipeId} className="dep-hover-recipe-card">
                        <div className="dep-hover-recipe-head">
                          <span>{rec.recipeName}</span>
                          <span className="dep-hover-base-rate">
                            Base {formatRate(rec.outputPerMin)}/m
                          </span>
                        </div>
                        {rec.inputs.length > 0 && (
                          <div className="dep-hover-inputs">
                            {rec.inputs.map((inp) => (
                              <span key={inp.itemId} className="dep-hover-input-chip">
                                <ItemIcon
                                  itemId={inp.itemId}
                                  category={inp.category}
                                  size={13}
                                />
                                {formatRate(inp.perMinute)}/m {inp.name}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="dep-hover-stations">
                          {rec.stations.map((st) => (
                            <div key={st.buildingId} className="dep-hover-station-row">
                              <span className="dep-hover-station-name">
                                <BuildingIcon
                                  buildingId={st.buildingId}
                                  category={st.category}
                                  size={15}
                                />
                                {st.buildingName}
                              </span>
                              <span className="dep-hover-version-rates">
                                {st.versions.map((v) => (
                                  <span
                                    key={v.versionId}
                                    className="dep-hover-ver-pill"
                                  >
                                    {v.versionId.toUpperCase()}:{' '}
                                    <strong>{formatRate(v.ratePerMin)}/m</strong>
                                  </span>
                                ))}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          <div className="dep-canvas-hint">
            {viewMode === 'single'
              ? 'Drag to pan · Scroll to zoom · Click any node to focus its tree'
              : 'Hover or click any item to trace upstream inputs (cyan) & downstream outputs (green) · Double-click to inspect rates'}
          </div>
        </div>
      </div>

      {/* Right Summary Panel: Raw Resources, Intermediates, Alternate Recipes, Used In */}
      <aside className="dep-summary">
        <div className="dep-summary-section">
          <div className="dep-summary-title">
            <Layers size={14} />
            <span>Raw Resources Required</span>
            {graph && (
              <span className="dep-count-badge">{graph.rawResources.length}</span>
            )}
          </div>
          {graph && graph.rawResources.length > 0 ? (
            <div className="dep-summary-list">
              {graph.rawResources.map((res) => (
                <button
                  key={res.itemId}
                  type="button"
                  className="dep-summary-row"
                  onClick={() => handleSelectItem(res.itemId)}
                  title={`Focus graph on ${res.name}`}
                >
                  <div className="dep-summary-row-main">
                    <ItemIcon itemId={res.itemId} category={res.category} size={17} />
                    <span className="dep-summary-name">{res.name}</span>
                    <span className="dep-summary-rate">
                      {formatRate(res.requiredPerMin)}/m
                    </span>
                  </div>
                  <div className="dep-summary-sub">
                    {res.buildingCount > 0 && res.buildingNames[0]
                      ? `${formatRate(res.buildingCount)}× ${res.buildingNames[0]}`
                      : 'Base resource (no extractor recipe)'}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="dep-empty-note">No raw resources resolved.</div>
          )}
        </div>

        {graph && graph.intermediateResources.length > 0 && (
          <div className="dep-summary-section">
            <div className="dep-summary-title">
              <Crosshair size={14} />
              <span>Intermediate Steps</span>
              <span className="dep-count-badge">
                {graph.intermediateResources.length}
              </span>
            </div>
            <div className="dep-summary-list">
              {graph.intermediateResources.map((step) => (
                <button
                  key={step.itemId}
                  type="button"
                  className="dep-summary-row"
                  onClick={() => handleSelectItem(step.itemId)}
                  title={`Focus graph on ${step.name}`}
                >
                  <div className="dep-summary-row-main">
                    <ItemIcon itemId={step.itemId} category={step.category} size={17} />
                    <span className="dep-summary-name">{step.name}</span>
                    <span className="dep-summary-rate">
                      {formatRate(step.requiredPerMin)}/m
                    </span>
                  </div>
                  <div className="dep-summary-sub">
                    {step.buildingCount > 0 && step.buildingNames[0]
                      ? `${formatRate(step.buildingCount)}× ${step.buildingNames[0]}`
                      : step.recipeName ?? 'Crafted'}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {multiRecipeNodes.length > 0 && (
          <div className="dep-summary-section">
            <div className="dep-summary-title">
              <GitBranch size={14} />
              <span>Alternate Recipes</span>
            </div>
            <div className="dep-summary-list">
              {multiRecipeNodes.map((node) => (
                <label key={node.itemId} className="dep-alt-recipe-row">
                  <span className="dep-alt-label">
                    <ItemIcon itemId={node.itemId} category={node.category} size={15} />
                    {node.name}
                  </span>
                  <select
                    value={node.recipe?.id ?? ''}
                    onChange={(e) =>
                      setRecipeOverrides((prev) => ({
                        ...prev,
                        [node.itemId]: e.target.value,
                      }))
                    }
                  >
                    {node.availableRecipes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="dep-summary-section">
          <div className="dep-summary-title">
            <ArrowRight size={14} />
            <span>Used In (Downstream)</span>
            <span className="dep-count-badge">{downstreamUsage.length}</span>
          </div>
          {downstreamUsage.length > 0 ? (
            <div className="dep-used-in-list">
              {downstreamUsage.map((use) => (
                <button
                  key={`${use.recipeId}-${use.itemId}`}
                  type="button"
                  className="dep-used-in-chip"
                  onClick={() => handleSelectItem(use.itemId)}
                >
                  <ItemIcon itemId={use.itemId} category={use.category} size={15} />
                  <span>{use.itemName}</span>
                  <span className="dep-used-in-rate">
                    ({formatRate(use.inputPerMin)}/m)
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="dep-empty-note">
              Final product — not used as a crafting input for other items.
            </div>
          )}
        </div>

        {selectedItemDef && (
          <div className="dep-summary-section">
            <div className="dep-summary-title">
              <span>Produced By</span>
            </div>
            <div className="dep-used-in-list">
              {(() => {
                const node = graph?.nodes.find((n) => n.itemId === selectedItemDef.id);
                if (!node || node.buildingIds.length === 0) {
                  return (
                    <div className="dep-empty-note">
                      World resource / no workstation recipe.
                    </div>
                  );
                }
                return node.buildingIds.map((bId, idx) => (
                  <button
                    key={bId}
                    type="button"
                    className="dep-used-in-chip"
                    onClick={() => setWorkstationFilter(bId)}
                    title={`Filter catalog by ${node.buildingNames[idx]}`}
                  >
                    <BuildingIcon buildingId={bId} size={15} />
                    <span>{node.buildingNames[idx]}</span>
                  </button>
                ));
              })()}
            </div>
          </div>
        )}
      </aside>
    </section>
  );
};
