import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Flame,
  GitBranch,
  Maximize2,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Table2,
  Upload,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
  Building2,
} from 'lucide-react';
import {
  getDefaultTargetRate,
  resolveProductionFlow,
  type FlowItemOverride,
  type FlowNode,
  type FlowPlanDocument,
  type FlowTierPreset,
} from '../engine/flowPlannerEngine';
import {
  createDefaultFlowPlannerWorkspace,
  createEmptyFlowPlan,
  loadFlowPlannerFromLocalStorage,
  saveFlowPlannerToLocalStorage,
  validateFlowPlanDocument,
  type FlowPlannerWorkspaceState,
} from '../storage/flowPlannerStorage';
import type { GameCatalog, ItemCategory } from '../types/catalog';
import { BuildingIcon, ItemIcon } from './GameIcons';

interface FlowPlannerViewProps {
  catalog: GameCatalog;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const NODE_W = 248;
const NODE_H = 148;
const COL_GAP = 148;
const ROW_GAP = 26;

const CATEGORY_COLORS: Record<ItemCategory, string> = {
  raw: '#f59e0b',
  fluid: '#a855f7',
  refined: '#f97316',
  component: '#3b82f6',
  advanced: '#22d3ee',
  consumable: '#10b981',
  equipment: '#f43f5e',
};

function formatRate(val: number): string {
  if (Number.isInteger(val)) return String(val);
  return Number(val.toFixed(2)).toString();
}

function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

interface PositionedFlowNode {
  node: FlowNode;
  x: number;
  y: number;
}

export const FlowPlannerView: React.FC<FlowPlannerViewProps> = ({
  catalog,
  onClose,
  onNotify,
}) => {
  const [workspace, setWorkspace] = useState<FlowPlannerWorkspaceState>(
    () =>
      loadFlowPlannerFromLocalStorage() ??
      createDefaultFlowPlannerWorkspace(catalog)
  );
  const [viewMode, setViewMode] = useState<'graph' | 'table'>('graph');
  const [showSummary, setShowSummary] = useState(true);
  const [pinnedItemId, setPinnedItemId] = useState<string | null>(null);
  const [configItemId, setConfigItemId] = useState<string | null>(null);
  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});

  // Add-target picker state
  const [showTargetPicker, setShowTargetPicker] = useState(false);
  const [targetSearch, setTargetSearch] = useState('');
  const pickerRef = useRef<HTMLDivElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  // Pan & zoom state
  const canvasRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const [zoom, setZoom] = useState(0.95);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  // Persist workspace to localStorage
  useEffect(() => {
    saveFlowPlannerToLocalStorage(workspace);
  }, [workspace]);

  // Close target picker on outside click
  useEffect(() => {
    if (!showTargetPicker) return;
    const onDocClick = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowTargetPicker(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [showTargetPicker]);

  const activePlan = useMemo(
    () =>
      workspace.tabs.find((t) => t.id === workspace.activeTabId) ??
      workspace.tabs[0],
    [workspace]
  );

  const updateActivePlan = useCallback(
    (updater: (plan: FlowPlanDocument) => FlowPlanDocument) => {
      setWorkspace((prev) => ({
        ...prev,
        tabs: prev.tabs.map((t) =>
          t.id === prev.activeTabId ? updater(t) : t
        ),
      }));
    },
    []
  );

  const flowResult = useMemo(
    () => resolveProductionFlow(catalog, activePlan),
    [catalog, activePlan]
  );

  // Reset pin/config if item is no longer in flow
  useEffect(() => {
    if (
      pinnedItemId &&
      !flowResult.nodes.some((n) => n.itemId === pinnedItemId)
    ) {
      setPinnedItemId(null);
    }
    if (
      configItemId &&
      !flowResult.nodes.some((n) => n.itemId === configItemId)
    ) {
      setConfigItemId(null);
    }
  }, [flowResult.nodes, pinnedItemId, configItemId]);

  // Compute direct neighbors of pinned node for highlighting
  const pinnedConnections = useMemo(() => {
    if (!pinnedItemId) return null;
    const connectedNodes = new Set<string>([pinnedItemId]);
    const connectedEdges = new Set<string>();
    for (const edge of flowResult.edges) {
      if (edge.fromItemId === pinnedItemId || edge.toItemId === pinnedItemId) {
        connectedNodes.add(edge.fromItemId);
        connectedNodes.add(edge.toItemId);
        connectedEdges.add(edge.id);
      }
    }
    return { connectedNodes, connectedEdges };
  }, [flowResult.edges, pinnedItemId]);

  // Layered left-to-right layout
  const layout = useMemo(() => {
    const columns = new Map<number, FlowNode[]>();
    for (const node of flowResult.nodes) {
      const col = flowResult.maxDepth - node.depth;
      const list = columns.get(col) ?? [];
      list.push(node);
      columns.set(col, list);
    }

    const positions = new Map<string, PositionedFlowNode>();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const [col, colNodes] of columns.entries()) {
      colNodes.sort(
        (a, b) =>
          Number(b.isTarget) - Number(a.isTarget) ||
          b.requiredPerMin - a.requiredPerMin ||
          a.name.localeCompare(b.name)
      );
      const totalHeight =
        colNodes.length * NODE_H + Math.max(0, colNodes.length - 1) * ROW_GAP;
      const startY = -totalHeight / 2;
      const x = col * (NODE_W + COL_GAP);

      colNodes.forEach((node, idx) => {
        const y = startY + idx * (NODE_H + ROW_GAP);
        positions.set(node.itemId, { node, x, y });
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x + NODE_W);
        maxY = Math.max(maxY, y + NODE_H);
      });
    }

    if (!Number.isFinite(minX)) {
      return {
        positions,
        bounds: { minX: 0, minY: 0, maxX: NODE_W, maxY: NODE_H },
      };
    }

    return { positions, bounds: { minX, minY, maxX, maxY } };
  }, [flowResult]);

  const fitToView = useCallback(() => {
    const el = canvasRef.current;
    if (!el || flowResult.nodes.length === 0) return;
    const rect = el.getBoundingClientRect();
    const pad = 64;
    const width = Math.max(1, layout.bounds.maxX - layout.bounds.minX);
    const height = Math.max(1, layout.bounds.maxY - layout.bounds.minY);
    const scaleX = (rect.width - pad * 2) / width;
    const scaleY = (rect.height - pad * 2) / height;
    const nextZoom = Math.max(0.25, Math.min(1.15, Math.min(scaleX, scaleY)));
    const centerX = (layout.bounds.minX + layout.bounds.maxX) / 2;
    const centerY = (layout.bounds.minY + layout.bounds.maxY) / 2;
    setZoom(nextZoom);
    setPan({
      x: rect.width / 2 - centerX * nextZoom,
      y: rect.height / 2 - centerY * nextZoom,
    });
  }, [flowResult.nodes.length, layout.bounds]);

  // Fit on tab switch or first target load
  const lastFitKeyRef = useRef<string>('');
  useEffect(() => {
    const fitKey = `${activePlan.id}:${activePlan.targets
      .map((t) => t.itemId)
      .join(',')}:${viewMode}`;
    if (viewMode === 'graph' && fitKey !== lastFitKeyRef.current) {
      lastFitKeyRef.current = fitKey;
      const timer = setTimeout(fitToView, 20);
      return () => clearTimeout(timer);
    }
  }, [activePlan.id, activePlan.targets, fitToView, viewMode]);

  // Native non-passive wheel listener to prevent browser zoom on pinch / Ctrl+wheel
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || viewMode !== 'graph') return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;

      setZoom((prevZoom) => {
        const nextZoom = Math.max(0.2, Math.min(2.2, prevZoom * factor));
        const ratio = nextZoom / prevZoom;
        setPan((prevPan) => ({
          x: cursorX - (cursorX - prevPan.x) * ratio,
          y: cursorY - (cursorY - prevPan.y) * ratio,
        }));
        return nextZoom;
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [viewMode]);

  // Tab management
  const handleAddTab = () => {
    const nextNum = workspace.tabs.length + 1;
    const newTab = createEmptyFlowPlan(`Plan ${nextNum}`);
    setWorkspace((prev) => ({
      ...prev,
      activeTabId: newTab.id,
      tabs: [...prev.tabs, newTab],
    }));
    setPinnedItemId(null);
    setConfigItemId(null);
  };

  const handleDuplicateTab = () => {
    const clone: FlowPlanDocument = {
      ...activePlan,
      id: `plan-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`,
      name: `${activePlan.name} (Copy)`,
      targets: activePlan.targets.map((t) => ({ ...t })),
      overrides: Object.fromEntries(
        Object.entries(activePlan.overrides).map(([k, v]) => [k, { ...v }])
      ),
    };
    setWorkspace((prev) => ({
      ...prev,
      activeTabId: clone.id,
      tabs: [...prev.tabs, clone],
    }));
  };

  const handleCloseTab = (tabId: string) => {
    if (workspace.tabs.length <= 1) return;
    setWorkspace((prev) => {
      const idx = prev.tabs.findIndex((t) => t.id === tabId);
      const nextTabs = prev.tabs.filter((t) => t.id !== tabId);
      const nextActive =
        prev.activeTabId === tabId
          ? nextTabs[Math.max(0, idx - 1)].id
          : prev.activeTabId;
      return { ...prev, activeTabId: nextActive, tabs: nextTabs };
    });
  };

  const commitRenameTab = () => {
    if (!renamingTabId) return;
    const trimmed = renameDraft.trim();
    if (trimmed) {
      setWorkspace((prev) => ({
        ...prev,
        tabs: prev.tabs.map((t) =>
          t.id === renamingTabId ? { ...t, name: trimmed } : t
        ),
      }));
    }
    setRenamingTabId(null);
  };

  // Target management
  const handleAddTarget = (itemId: string) => {
    const defaultRate = getDefaultTargetRate(catalog, itemId);
    updateActivePlan((plan) => {
      const existing = plan.targets.find((t) => t.itemId === itemId);
      if (existing) {
        return {
          ...plan,
          targets: plan.targets.map((t) =>
            t.itemId === itemId
              ? { ...t, targetPerMin: t.targetPerMin + defaultRate }
              : t
          ),
        };
      }
      return {
        ...plan,
        targets: [...plan.targets, { itemId, targetPerMin: defaultRate }],
      };
    });
    setShowTargetPicker(false);
    setTargetSearch('');
  };

  const handleUpdateTargetRate = (itemId: string, raw: string) => {
    setRateDrafts((prev) => ({ ...prev, [itemId]: raw }));
    const val = Number(raw);
    if (!Number.isFinite(val) || val <= 0) return;
    updateActivePlan((plan) => ({
      ...plan,
      targets: plan.targets.map((t) =>
        t.itemId === itemId ? { ...t, targetPerMin: val } : t
      ),
    }));
  };

  const handleCommitTargetRate = (itemId: string) => {
    setRateDrafts((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  const handleRemoveTarget = (itemId: string) => {
    updateActivePlan((plan) => ({
      ...plan,
      targets: plan.targets.filter((t) => t.itemId !== itemId),
    }));
  };

  const handleSetTierPreset = (preset: FlowTierPreset) => {
    updateActivePlan((plan) => ({
      ...plan,
      tierPreset: preset,
    }));
  };

  const handleSetOverride = (
    itemId: string,
    patch: Partial<FlowItemOverride>
  ) => {
    updateActivePlan((plan) => {
      const current = plan.overrides[itemId] ?? {};
      const next: FlowItemOverride = { ...current, ...patch };
      if (!next.recipeId && !next.buildingId && !next.versionId) {
        const rest = { ...plan.overrides };
        delete rest[itemId];
        return { ...plan, overrides: rest };
      }
      return {
        ...plan,
        overrides: { ...plan.overrides, [itemId]: next },
      };
    });
  };

  const handleClearOverrides = () => {
    updateActivePlan((plan) => ({ ...plan, overrides: {} }));
  };

  const handleExportPlan = () => {
    const slug = activePlan.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    downloadJson(`${slug || 'flow-plan'}.json`, activePlan);
    onNotify?.(`Exported "${activePlan.name}"`);
  };

  const handleImportPlan = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const res = validateFlowPlanDocument(parsed);
      if (!res.ok || !res.data) {
        onNotify?.(`Invalid flow plan JSON: ${res.error}`);
        return;
      }
      const imported: FlowPlanDocument = {
        ...res.data,
        id: `plan-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
      };
      setWorkspace((prev) => ({
        ...prev,
        activeTabId: imported.id,
        tabs: [...prev.tabs, imported],
      }));
      onNotify?.(`Imported flow plan "${imported.name}"`);
    } catch {
      onNotify?.('Failed to parse flow plan JSON file.');
    }
  };

  // Searchable items for Add Target picker
  const pickerItems = useMemo(() => {
    const q = targetSearch.trim().toLowerCase();
    const list = catalog.items.filter((item) => {
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [catalog.items, targetSearch]);

  const itemMap = useMemo(
    () => new Map(catalog.items.map((i) => [i.id, i])),
    [catalog.items]
  );

  const overrideCount = Object.keys(activePlan.overrides).length;

  const renderNodeConfigControls = (node: FlowNode) => {
    if (!node.recipe) return null;
    const ov = activePlan.overrides[node.itemId];
    return (
      <div
        className="fp-node-config"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        {node.availableRecipes.length > 1 && (
          <label className="fp-config-row">
            <span>Recipe</span>
            <select
              value={node.recipe.id}
              onChange={(e) =>
                handleSetOverride(node.itemId, {
                  recipeId: e.target.value,
                  buildingId: undefined,
                  versionId: undefined,
                })
              }
            >
              {node.availableRecipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {node.availableBuildings.length > 1 && node.building && (
          <label className="fp-config-row">
            <span>Station</span>
            <select
              value={node.building.id}
              onChange={(e) =>
                handleSetOverride(node.itemId, {
                  buildingId: e.target.value,
                  versionId: undefined,
                })
              }
            >
              {node.availableBuildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {node.building && node.building.versions.length > 1 && node.version && (
          <label className="fp-config-row">
            <span>Tier</span>
            <select
              value={node.version.versionId}
              onChange={(e) =>
                handleSetOverride(node.itemId, { versionId: e.target.value })
              }
            >
              {node.building.versions.map((v) => (
                <option key={v.versionId} value={v.versionId}>
                  {v.label} ({v.speedMultiplier}× · {v.powerMW}MW · {v.heatLoad}H)
                </option>
              ))}
            </select>
          </label>
        )}

        {ov && (
          <button
            type="button"
            className="btn-chip fp-reset-btn"
            onClick={() =>
              handleSetOverride(node.itemId, {
                recipeId: undefined,
                buildingId: undefined,
                versionId: undefined,
              })
            }
          >
            <RotateCcw size={11} /> Reset node
          </button>
        )}
      </div>
    );
  };

  const renderTableSection = (title: string, sectionNodes: FlowNode[]) => {
    if (sectionNodes.length === 0) return null;
    return (
      <section className="fp-table-section">
        <div className="fp-table-section-header">
          <h4>{title}</h4>
          <span className="fp-badge">{sectionNodes.length} items</span>
        </div>
        <div className="fp-table-grid">
          {sectionNodes.map((node) => {
            const hasMultipleOptions =
              node.availableRecipes.length > 1 ||
              node.availableBuildings.length > 1 ||
              (node.building && node.building.versions.length > 1);
            return (
              <div key={node.itemId} className="fp-table-card">
                <div className="fp-node-head">
                  <div className="fp-node-title">
                    <ItemIcon
                      itemId={node.itemId}
                      category={node.category}
                      size={22}
                    />
                    <div>
                      <div className="fp-node-name">{node.name}</div>
                      <div className="fp-node-sub">
                        {formatRate(node.requiredPerMin)}/min
                        {node.isTarget && node.downstreamPerMin > 0 && (
                          <span>
                            {' '}
                            (Target {formatRate(node.targetPerMin)} + Feeds{' '}
                            {formatRate(node.downstreamPerMin)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {node.buildingCount > 0 && (
                    <span className="fp-count-pill">×{node.buildingCount}</span>
                  )}
                </div>

                {node.building && node.version ? (
                  <>
                    <div className="fp-cap-row">
                      <span>Capacity</span>
                      <span>{formatRate(node.capacityPercent)}% used</span>
                    </div>
                    <div className="fp-cap-track">
                      <div
                        className={`fp-cap-fill ${
                          node.capacityPercent >= 85
                            ? 'high'
                            : node.capacityPercent >= 45
                            ? 'mid'
                            : 'low'
                        }`}
                        style={{ width: `${Math.min(100, node.capacityPercent)}%` }}
                      />
                    </div>
                    <div className="fp-station-row">
                      <span className="fp-station-label">
                        <BuildingIcon
                          buildingId={node.building.id}
                          category={node.building.category}
                          size={15}
                        />
                        {node.building.name} {node.version.label}
                      </span>
                      <span className="fp-station-meta">
                        {formatRate(node.perBuildingRate)}/min ea · ⚡{node.powerMW} · 🔥
                        {node.heatLoad}
                      </span>
                    </div>
                    {hasMultipleOptions && renderNodeConfigControls(node)}
                  </>
                ) : (
                  <div className="fp-node-sub">Manual / Uncraftable resource</div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="fp-shell">
      {/* Row 1: Saved Planner Tabs Bar */}
      <div className="fp-tabbar">
        <div className="fp-tabs-list">
          {workspace.tabs.map((tab) => {
            const isActive = tab.id === activePlan.id;
            const isRenaming = renamingTabId === tab.id;
            return (
              <div
                key={tab.id}
                className={`fp-tab ${isActive ? 'active' : ''}`}
                onClick={() => {
                  if (!isActive) {
                    setWorkspace((prev) => ({ ...prev, activeTabId: tab.id }));
                    setPinnedItemId(null);
                    setConfigItemId(null);
                  }
                }}
                onDoubleClick={() => {
                  setRenamingTabId(tab.id);
                  setRenameDraft(tab.name);
                }}
                title="Double-click to rename plan"
              >
                {isRenaming ? (
                  <input
                    className="fp-tab-rename-input"
                    value={renameDraft}
                    autoFocus
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={commitRenameTab}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRenameTab();
                      if (e.key === 'Escape') setRenamingTabId(null);
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <span className="fp-tab-label">{tab.name}</span>
                )}
                <span className="fp-tab-count">{tab.targets.length}</span>
                {workspace.tabs.length > 1 && (
                  <button
                    type="button"
                    className="fp-tab-close"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCloseTab(tab.id);
                    }}
                    title="Close plan tab"
                    aria-label={`Close ${tab.name}`}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            className="btn-chip fp-add-tab-btn"
            onClick={handleAddTab}
            title="New Flow Plan tab"
          >
            <Plus size={13} /> New Plan
          </button>
        </div>

        <div className="fp-tabbar-actions">
          <button
            type="button"
            className="btn-action"
            onClick={handleDuplicateTab}
            title="Duplicate active plan"
          >
            <Copy size={13} /> Duplicate
          </button>
          <button
            type="button"
            className="btn-action"
            onClick={handleExportPlan}
            title="Export active flow plan as JSON"
          >
            <Download size={13} /> Export Plan
          </button>
          <button
            type="button"
            className="btn-action"
            onClick={() => importFileRef.current?.click()}
            title="Import flow plan JSON into a new tab"
          >
            <Upload size={13} /> Import Plan
          </button>
          <input
            ref={importFileRef}
            type="file"
            accept=".json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportPlan(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn-action"
            onClick={onClose}
            title="Return to 2D Base Map (Esc)"
          >
            <X size={13} /> Back to Map
          </button>
        </div>
      </div>

      {/* Row 2: Multi-Target & Controls Toolbar */}
      <div className="fp-controls-bar">
        <div className="fp-targets-strip">
          {activePlan.targets.map((t) => {
            const item = itemMap.get(t.itemId);
            return (
              <div key={t.itemId} className="fp-target-chip">
                <ItemIcon
                  itemId={t.itemId}
                  category={item?.category ?? 'component'}
                  size={18}
                />
                <span className="fp-target-name">{item?.name ?? t.itemId}</span>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  className="fp-target-rate-input"
                  value={rateDrafts[t.itemId] ?? String(t.targetPerMin)}
                  onChange={(e) =>
                    handleUpdateTargetRate(t.itemId, e.target.value)
                  }
                  onBlur={() => handleCommitTargetRate(t.itemId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCommitTargetRate(t.itemId);
                  }}
                  aria-label={`Target rate per minute for ${item?.name ?? t.itemId}`}
                />
                <span className="fp-target-unit">/min</span>
                <button
                  type="button"
                  className="fp-target-remove"
                  onClick={() => handleRemoveTarget(t.itemId)}
                  title="Remove target"
                  aria-label={`Remove ${item?.name ?? t.itemId}`}
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}

          <div className="fp-picker-wrap" ref={pickerRef}>
            <button
              type="button"
              className="btn-chip active"
              onClick={() => setShowTargetPicker((s) => !s)}
            >
              <Plus size={13} /> Add Target
            </button>

            {showTargetPicker && (
              <div className="fp-picker-dropdown">
                <div className="fp-picker-search">
                  <Search size={13} />
                  <input
                    type="text"
                    placeholder="Search item to produce…"
                    value={targetSearch}
                    autoFocus
                    onChange={(e) => setTargetSearch(e.target.value)}
                  />
                </div>
                <div className="fp-picker-list">
                  {pickerItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="fp-picker-item"
                      onClick={() => handleAddTarget(item.id)}
                    >
                      <ItemIcon
                        itemId={item.id}
                        category={item.category}
                        size={18}
                      />
                      <span className="fp-picker-item-name">{item.name}</span>
                      <span
                        className="fp-cat-dot"
                        style={{ background: CATEGORY_COLORS[item.category] }}
                      />
                    </button>
                  ))}
                  {pickerItems.length === 0 && (
                    <div className="fp-picker-empty">No matching items</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="fp-right-controls">
          <div className="fp-segmented" title="Default building tier preset">
            <button
              type="button"
              className={`fp-seg-btn ${
                activePlan.tierPreset === 'standard' ? 'active' : ''
              }`}
              onClick={() => handleSetTierPreset('standard')}
            >
              v.1 Standard
            </button>
            <button
              type="button"
              className={`fp-seg-btn ${
                activePlan.tierPreset === 'upgraded' ? 'active' : ''
              }`}
              onClick={() => handleSetTierPreset('upgraded')}
            >
              v.2 Upgraded
            </button>
          </div>

          {overrideCount > 0 && (
            <button
              type="button"
              className="btn-chip"
              onClick={handleClearOverrides}
              title="Clear all per-item recipe/station overrides"
            >
              <RotateCcw size={12} /> Overrides ({overrideCount})
            </button>
          )}

          <div className="fp-segmented">
            <button
              type="button"
              className={`fp-seg-btn ${viewMode === 'graph' ? 'active' : ''}`}
              onClick={() => setViewMode('graph')}
            >
              <GitBranch size={13} /> Graph
            </button>
            <button
              type="button"
              className={`fp-seg-btn ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
            >
              <Table2 size={13} /> Table
            </button>
          </div>

          <button
            type="button"
            className={`btn-chip ${showSummary ? 'active' : ''}`}
            onClick={() => setShowSummary((s) => !s)}
            title="Toggle Production Requirements Summary"
          >
            <Building2 size={13} /> {flowResult.totalBuildings} · ⚡
            {formatRate(flowResult.totalPowerMW)}MW · 🔥
            {formatRate(flowResult.totalHeatLoad)}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className={`fp-body ${showSummary ? 'with-summary' : ''}`}>
        {flowResult.nodes.length === 0 ? (
          <div className="fp-empty-state">
            <GitBranch size={36} />
            <h3>No Target Items Selected</h3>
            <p>
              Click <strong>+ Add Target</strong> above to pick one or more
              items and set your desired <code>/min</code> throughput.
            </p>
            <button
              type="button"
              className="btn-chip active"
              onClick={() => setShowTargetPicker(true)}
            >
              <Plus size={14} /> Select Target Item
            </button>
          </div>
        ) : viewMode === 'graph' ? (
          <div
            ref={canvasRef}
            className="fp-graph-canvas"
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              dragRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                origPanX: pan.x,
                origPanY: pan.y,
              };
            }}
            onMouseMove={(e) => {
              if (!dragRef.current) return;
              const dx = e.clientX - dragRef.current.startX;
              const dy = e.clientY - dragRef.current.startY;
              setPan({
                x: dragRef.current.origPanX + dx,
                y: dragRef.current.origPanY + dy,
              });
            }}
            onMouseUp={() => {
              dragRef.current = null;
            }}
            onMouseLeave={() => {
              dragRef.current = null;
            }}
          >
            {/* Floating Zoom/Fit Controls */}
            <div className="fp-canvas-controls">
              <button
                type="button"
                className="btn-chip"
                onClick={() => setZoom((z) => Math.min(2.2, z * 1.15))}
                title="Zoom In"
              >
                <ZoomIn size={14} />
              </button>
              <button
                type="button"
                className="btn-chip"
                onClick={() => setZoom((z) => Math.max(0.2, z * 0.85))}
                title="Zoom Out"
              >
                <ZoomOut size={14} />
              </button>
              <button
                type="button"
                className="btn-chip"
                onClick={fitToView}
                title="Fit Flow to View"
              >
                <Maximize2 size={14} />
              </button>
              {pinnedItemId && (
                <button
                  type="button"
                  className="btn-chip active"
                  onClick={() => setPinnedItemId(null)}
                  title="Clear pinned highlight"
                >
                  <Pin size={13} /> Unpin
                </button>
              )}
            </div>

            {flowResult.hasCycles && (
              <div className="fp-cycle-banner">
                Cycle detected in custom catalog recipes — cyclic edges are
                highlighted in red.
              </div>
            )}

            {/* Transformed World Container (SVG Edges + HTML Node Cards) */}
            <div
              className="fp-world"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: '0 0',
              }}
            >
              <svg className="fp-edges-svg" overflow="visible">
                <defs>
                  <marker
                    id="fp-arrow"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b" />
                  </marker>
                  <marker
                    id="fp-arrow-pin"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b" />
                  </marker>
                  <marker
                    id="fp-arrow-cycle"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#ef4444" />
                  </marker>
                </defs>

                {flowResult.edges.map((edge) => {
                  const fromPos = layout.positions.get(edge.fromItemId);
                  const toPos = layout.positions.get(edge.toItemId);
                  if (!fromPos || !toPos) return null;

                  const x1 = fromPos.x + NODE_W;
                  const y1 = fromPos.y + NODE_H / 2;
                  const x2 = toPos.x;
                  const y2 = toPos.y + NODE_H / 2;
                  const cpx = Math.max(48, Math.abs(x2 - x1) * 0.45);
                  const pathD = `M ${x1} ${y1} C ${x1 + cpx} ${y1}, ${
                    x2 - cpx
                  } ${y2}, ${x2} ${y2}`;

                  const isHighlighted =
                    pinnedConnections?.connectedEdges.has(edge.id) ?? false;
                  const isDimmed =
                    pinnedConnections !== null && !isHighlighted;

                  const stroke = edge.isCycle
                    ? '#ef4444'
                    : isHighlighted
                    ? '#f59e0b'
                    : '#475569';
                  const markerEnd = edge.isCycle
                    ? 'url(#fp-arrow-cycle)'
                    : isHighlighted
                    ? 'url(#fp-arrow-pin)'
                    : 'url(#fp-arrow)';

                  const midX = (x1 + x2) / 2;
                  const midY = (y1 + y2) / 2;

                  return (
                    <g
                      key={edge.id}
                      style={{ opacity: isDimmed ? 0.16 : 1 }}
                    >
                      <path
                        d={pathD}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={isHighlighted ? 2.6 : 1.8}
                        strokeDasharray={edge.isCycle ? '6 4' : undefined}
                        markerEnd={markerEnd}
                      />
                      <g transform={`translate(${midX}, ${midY})`}>
                        <rect
                          x={-54}
                          y={-12}
                          width={108}
                          height={24}
                          rx={6}
                          fill={isHighlighted ? '#1e1b13' : '#0f172a'}
                          stroke={isHighlighted ? '#f59e0b' : '#334155'}
                          strokeWidth={1}
                        />
                        <text
                          textAnchor="middle"
                          y={4}
                          fill={isHighlighted ? '#fbbf24' : '#cbd5e1'}
                          fontSize={10.5}
                          fontWeight={600}
                        >
                          {formatRate(edge.requiredPerMin)}/min
                        </text>
                      </g>
                    </g>
                  );
                })}
              </svg>

              {/* HTML Node Cards */}
              {flowResult.nodes.map((node) => {
                const pos = layout.positions.get(node.itemId);
                if (!pos) return null;

                const isPinned = pinnedItemId === node.itemId;
                const isConnected =
                  pinnedConnections?.connectedNodes.has(node.itemId) ?? false;
                const isDimmed = pinnedConnections !== null && !isConnected;
                const isConfigOpen = configItemId === node.itemId;
                const hasOverride = Boolean(activePlan.overrides[node.itemId]);
                const canConfigure =
                  node.availableRecipes.length > 1 ||
                  node.availableBuildings.length > 1 ||
                  (node.building && node.building.versions.length > 1);

                return (
                  <div
                    key={node.itemId}
                    className={`fp-node-card ${
                      node.isTarget ? 'is-target' : ''
                    } ${isPinned ? 'is-pinned' : ''} ${
                      isDimmed ? 'is-dimmed' : ''
                    }`}
                    style={{
                      left: pos.x,
                      top: pos.y,
                      width: NODE_W,
                      minHeight: NODE_H,
                      borderTopColor: CATEGORY_COLORS[node.category],
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <div className="fp-node-head">
                      <div className="fp-node-title">
                        <ItemIcon
                          itemId={node.itemId}
                          category={node.category}
                          size={22}
                        />
                        <div className="fp-node-title-text">
                          <span className="fp-node-name" title={node.name}>
                            {node.name}
                          </span>
                          {node.isTarget && (
                            <span className="fp-role-badge target">Target</span>
                          )}
                          {!node.isTarget && node.isRaw && (
                            <span className="fp-role-badge raw">Raw</span>
                          )}
                        </div>
                      </div>

                      <div className="fp-node-actions">
                        {canConfigure && (
                          <button
                            type="button"
                            className={`fp-icon-btn ${
                              isConfigOpen || hasOverride ? 'active' : ''
                            }`}
                            onClick={() =>
                              setConfigItemId((cur) =>
                                cur === node.itemId ? null : node.itemId
                              )
                            }
                            title="Configure recipe / workstation / tier"
                          >
                            <Settings2 size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className={`fp-icon-btn ${isPinned ? 'pinned' : ''}`}
                          onClick={() =>
                            setPinnedItemId((cur) =>
                              cur === node.itemId ? null : node.itemId
                            )
                          }
                          title="Pin node to highlight direct connections"
                        >
                          <Pin size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="fp-node-rate-row">
                      <strong className="fp-rate-value">
                        {formatRate(node.requiredPerMin)}
                        <span>/min</span>
                      </strong>
                      {node.isTarget && node.downstreamPerMin > 0 && (
                        <span className="fp-split-hint">
                          T:{formatRate(node.targetPerMin)} · F:
                          {formatRate(node.downstreamPerMin)}
                        </span>
                      )}
                    </div>

                    {node.building && node.version ? (
                      <>
                        <div className="fp-cap-row">
                          <span>Capacity</span>
                          <span>{formatRate(node.capacityPercent)}% used</span>
                        </div>
                        <div className="fp-cap-track">
                          <div
                            className={`fp-cap-fill ${
                              node.capacityPercent >= 85
                                ? 'high'
                                : node.capacityPercent >= 45
                                ? 'mid'
                                : 'low'
                            }`}
                            style={{
                              width: `${Math.min(100, node.capacityPercent)}%`,
                            }}
                          />
                        </div>
                        <div className="fp-station-footer">
                          <div className="fp-station-label">
                            <BuildingIcon
                              buildingId={node.building.id}
                              category={node.building.category}
                              size={16}
                            />
                            <span title={`${node.building.name} ${node.version.label}`}>
                              {node.building.name} {node.version.label}
                            </span>
                          </div>
                          <span className="fp-count-pill">
                            ×{node.buildingCount}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="fp-node-sub">
                        No automated recipe in catalog
                      </div>
                    )}

                    {isConfigOpen && renderNodeConfigControls(node)}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="fp-table-scroll">
            {renderTableSection('Target Outputs', flowResult.targetNodes)}
            {renderTableSection(
              'Intermediate Steps',
              flowResult.intermediateNodes
            )}
            {renderTableSection('Raw Resources', flowResult.rawNodes)}
          </div>
        )}

        {/* Right Collapsible Requirements Summary Panel */}
        {showSummary && (
          <aside className="fp-summary-panel">
            <div className="fp-summary-header">
              <h3>Requirements Summary</h3>
              <button
                type="button"
                className="fp-icon-btn"
                onClick={() => setShowSummary(false)}
                title="Hide Summary"
              >
                <X size={14} />
              </button>
            </div>

            <div className="fp-kpi-grid">
              <div className="fp-kpi-card">
                <span className="fp-kpi-label">
                  <Building2 size={13} /> Buildings
                </span>
                <strong>{flowResult.totalBuildings}</strong>
              </div>
              <div className="fp-kpi-card">
                <span className="fp-kpi-label">
                  <Zap size={13} /> Power
                </span>
                <strong>{formatRate(flowResult.totalPowerMW)} MW</strong>
              </div>
              <div className="fp-kpi-card">
                <span className="fp-kpi-label">
                  <Flame size={13} /> Heat
                </span>
                <strong>{formatRate(flowResult.totalHeatLoad)}</strong>
              </div>
            </div>

            <div className="fp-summary-section">
              <h4>Workstations Needed ({flowResult.buildingSummary.length})</h4>
              {flowResult.buildingSummary.length === 0 ? (
                <div className="fp-summary-empty">No buildings required</div>
              ) : (
                <div className="fp-summary-list">
                  {flowResult.buildingSummary.map((b) => {
                    const def = catalog.buildings.find(
                      (x) => x.id === b.buildingId
                    );
                    return (
                      <div key={b.key} className="fp-summary-row">
                        <div className="fp-summary-row-left">
                          <BuildingIcon
                            buildingId={b.buildingId}
                            category={def?.category ?? 'manufacturing'}
                            size={18}
                          />
                          <div>
                            <div className="fp-summary-name">
                              {b.buildingName}{' '}
                              <span className="fp-muted">{b.versionLabel}</span>
                            </div>
                            <div className="fp-summary-sub">
                              ⚡ {formatRate(b.powerMW)} MW · 🔥{' '}
                              {formatRate(b.heatLoad)}
                            </div>
                          </div>
                        </div>
                        <span className="fp-count-pill">×{b.count}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="fp-summary-section">
              <h4>
                Raw Resources (
                {flowResult.nodes.filter((n) => n.isRaw).length})
              </h4>
              <div className="fp-summary-list">
                {flowResult.nodes
                  .filter((n) => n.isRaw)
                  .map((n) => (
                    <div key={n.itemId} className="fp-summary-row">
                      <div className="fp-summary-row-left">
                        <ItemIcon
                          itemId={n.itemId}
                          category={n.category}
                          size={18}
                        />
                        <span className="fp-summary-name">{n.name}</span>
                      </div>
                      <span className="fp-rate-pill">
                        {formatRate(n.requiredPerMin)}/min
                      </span>
                    </div>
                  ))}
                {flowResult.nodes.filter((n) => n.isRaw).length === 0 && (
                  <div className="fp-summary-empty">None</div>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
