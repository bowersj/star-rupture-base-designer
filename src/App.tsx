import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import defaultCatalogJson from './data/catalog.json';
import {
  createEmptyDesign,
  createSampleMultiCoreDesign,
} from './data/sampleBase';
import {
  getBuildingCenter,
  getRotatedFootprint,
  hasBuildingCollision,
} from './engine/gridGeometry';
import { simulateBase } from './engine/simulateBase';
import {
  loadCustomCatalogFromLocalStorage,
  loadDesignFromLocalStorage,
  saveCustomCatalogToLocalStorage,
  saveDesignToLocalStorage,
  validateDesignDocument,
  validateGameCatalog,
} from './storage/designStorage';
import type { GameCatalog } from './types/catalog';
import type {
  BaseDesignDocument,
  PlacedBaseCore,
  PlacedBuilding,
  PlacedRail,
  Rotation,
} from './types/design';
import { BuildPalette, type ActiveTool } from './components/BuildPalette';
import { DependencyGraphView } from './components/DependencyGraphView';
import { FlowPlannerView } from './components/FlowPlannerView';
import { GridCanvas, type FocusRequest } from './components/GridCanvas';
import { InspectorPanel, type Selection } from './components/InspectorPanel';
import { ProductionPanel } from './components/ProductionPanel';
import { ThermalHud } from './components/ThermalHud';
import { Toolbar, type OverlayOptions } from './components/Toolbar';

const BUNDLED_CATALOG = defaultCatalogJson as GameCatalog;
const MAX_HISTORY = 40;

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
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

export const App: React.FC = () => {
  const [customCatalog, setCustomCatalog] = useState<GameCatalog | null>(() =>
    loadCustomCatalogFromLocalStorage()
  );
  const catalog = customCatalog ?? BUNDLED_CATALOG;

  const [design, setDesign] = useState<BaseDesignDocument>(
    () => loadDesignFromLocalStorage() ?? createSampleMultiCoreDesign()
  );
  const pastRef = useRef<BaseDesignDocument[]>([]);
  const futureRef = useRef<BaseDesignDocument[]>([]);

  const [activeFloor, setActiveFloor] = useState<number>(design.activeFloor ?? 0);
  const [activeTool, setActiveTool] = useState<ActiveTool>({ kind: 'select' });
  const [placementRotation, setPlacementRotation] = useState<Rotation>(0);
  const [selection, setSelection] = useState<Selection>(null);
  const [railStartBuildingId, setRailStartBuildingId] = useState<string | null>(
    null
  );
  const [overlays, setOverlays] = useState<OverlayOptions>({
    showCoreRadii: true,
    showHeatMap: false,
    showRailSpeeds: false,
  });
  const [hudPinnedOpen, setHudPinnedOpen] = useState(false);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [activeView, setActiveView] = useState<'map' | 'graph' | 'planner'>('map');
  const [graphInitialItemId, setGraphInitialItemId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const commitDesign = useCallback(
    (updater: (prev: BaseDesignDocument) => BaseDesignDocument) => {
      setDesign((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), prev];
        futureRef.current = [];
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    if (pastRef.current.length === 0) {
      showToast('Nothing to undo');
      return;
    }
    const previous = pastRef.current[pastRef.current.length - 1];
    pastRef.current = pastRef.current.slice(0, -1);
    setDesign((curr) => {
      futureRef.current = [curr, ...futureRef.current.slice(0, MAX_HISTORY - 1)];
      return previous;
    });
    showToast('Undid last change');
  }, [showToast]);

  const handleRedo = useCallback(() => {
    if (futureRef.current.length === 0) {
      showToast('Nothing to redo');
      return;
    }
    const next = futureRef.current[0];
    futureRef.current = futureRef.current.slice(1);
    setDesign((curr) => {
      pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), curr];
      return next;
    });
    showToast('Redid change');
  }, [showToast]);

  const requestFocusFitAll = useCallback(
    () => setFocusRequest({ kind: 'fit-all', key: Date.now() + Math.random() }),
    []
  );

  const requestFocusPoint = useCallback(
    (x: number, y: number, floor?: number) => {
      if (typeof floor === 'number' && floor !== activeFloor) {
        setActiveFloor(floor);
      }
      setFocusRequest({ kind: 'point', x, y, key: Date.now() + Math.random() });
    },
    [activeFloor]
  );

  useEffect(() => {
    saveDesignToLocalStorage({ ...design, activeFloor });
  }, [design, activeFloor]);

  const metrics = useMemo(() => simulateBase(design, catalog), [design, catalog]);

  const buildingMap = useMemo(
    () => new Map(catalog.buildings.map((b) => [b.id, b])),
    [catalog.buildings]
  );

  const handlePlaceCore = useCallback(
    (x: number, y: number, level: number) => {
      const newCore: PlacedBaseCore = {
        id: uid('core'),
        label: `Core #${design.baseCores.length + 1}`,
        level,
        x,
        y,
        floor: activeFloor,
      };
      commitDesign((prev) => ({
        ...prev,
        baseCores: [...prev.baseCores, newCore],
      }));
      setSelection({ kind: 'core', id: newCore.id });
    },
    [activeFloor, commitDesign, design.baseCores.length]
  );

  const handlePlaceBuilding = useCallback(
    (x: number, y: number, buildingId: string, versionId: string) => {
      const def = buildingMap.get(buildingId);
      if (!def) return;
      const fp = getRotatedFootprint(def, placementRotation, versionId);
      if (
        hasBuildingCollision(
          { x, y, width: fp.width, height: fp.height },
          activeFloor,
          design.buildings,
          buildingMap
        )
      ) {
        showToast('Space occupied on this floor — try another tile or switch floors.');
        return;
      }
      const defaultRecipe =
        catalog.recipes.find((r) => r.buildingIds.includes(buildingId))?.id ?? null;

      const newBuilding: PlacedBuilding = {
        id: uid('b'),
        buildingId,
        versionId,
        x,
        y,
        floor: activeFloor,
        rotation: placementRotation,
        recipeId: defaultRecipe,
      };
      commitDesign((prev) => ({
        ...prev,
        buildings: [...prev.buildings, newBuilding],
      }));
      setSelection({ kind: 'building', id: newBuilding.id });
    },
    [
      activeFloor,
      buildingMap,
      catalog.recipes,
      commitDesign,
      design.buildings,
      placementRotation,
      showToast,
    ]
  );

  const handleMoveCore = useCallback(
    (id: string, x: number, y: number) => {
      commitDesign((prev) => ({
        ...prev,
        baseCores: prev.baseCores.map((c) => (c.id === id ? { ...c, x, y } : c)),
      }));
    },
    [commitDesign]
  );

  const handleMoveBuilding = useCallback(
    (id: string, x: number, y: number, floorOverride?: number) => {
      const existing = design.buildings.find((b) => b.id === id);
      if (!existing) return;
      const def = buildingMap.get(existing.buildingId);
      if (!def) return;
      const targetFloor = floorOverride ?? existing.floor;
      const fp = getRotatedFootprint(def, existing.rotation, existing.versionId);
      if (
        hasBuildingCollision(
          { x, y, width: fp.width, height: fp.height },
          targetFloor,
          design.buildings,
          buildingMap,
          id
        )
      ) {
        showToast('Cannot move building there — space is occupied on that floor.');
        return;
      }
      commitDesign((prev) => ({
        ...prev,
        buildings: prev.buildings.map((b) =>
          b.id === id ? { ...b, x, y, floor: targetFloor } : b
        ),
      }));
    },
    [buildingMap, commitDesign, design.buildings, showToast]
  );

  const handleRotateBuilding = useCallback(
    (id: string) => {
      const existing = design.buildings.find((b) => b.id === id);
      if (!existing) return;
      const def = buildingMap.get(existing.buildingId);
      if (!def) return;
      const nextRot = ((existing.rotation + 90) % 360) as Rotation;
      const fp = getRotatedFootprint(def, nextRot, existing.versionId);
      if (
        hasBuildingCollision(
          { x: existing.x, y: existing.y, width: fp.width, height: fp.height },
          existing.floor,
          design.buildings,
          buildingMap,
          id
        )
      ) {
        showToast('Cannot rotate here — rotated footprint overlaps another building.');
        return;
      }
      commitDesign((prev) => ({
        ...prev,
        buildings: prev.buildings.map((b) =>
          b.id === id ? { ...b, rotation: nextRot } : b
        ),
      }));
    },
    [buildingMap, commitDesign, design.buildings, showToast]
  );

  const handleReverseRail = useCallback(
    (id: string) => {
      commitDesign((prev) => ({
        ...prev,
        rails: prev.rails.map((r) =>
          r.id === id
            ? {
                ...r,
                fromBuildingId: r.toBuildingId,
                toBuildingId: r.fromBuildingId,
                waypoints: r.waypoints ? [...r.waypoints].reverse() : [],
              }
            : r
        ),
      }));
      showToast('Reversed rail direction');
    },
    [commitDesign, showToast]
  );

  const handleDeleteSelection = useCallback(
    (sel: Selection) => {
      if (!sel) return;
      if (sel.kind === 'core') {
        commitDesign((prev) => ({
          ...prev,
          baseCores: prev.baseCores.filter((c) => c.id !== sel.id),
        }));
      } else if (sel.kind === 'building') {
        commitDesign((prev) => ({
          ...prev,
          buildings: prev.buildings.filter((b) => b.id !== sel.id),
          rails: prev.rails.filter(
            (r) => r.fromBuildingId !== sel.id && r.toBuildingId !== sel.id
          ),
        }));
      } else if (sel.kind === 'rail') {
        commitDesign((prev) => ({
          ...prev,
          rails: prev.rails.filter((r) => r.id !== sel.id),
        }));
      }
      setSelection(null);
    },
    [commitDesign]
  );

  const handlePickToolFromSelection = useCallback(
    (sel: NonNullable<Selection>) => {
      if (sel.kind === 'core') {
        const core = design.baseCores.find((c) => c.id === sel.id);
        if (core) {
          setActiveTool({ kind: 'core', level: core.level });
          showToast(`Picked Base Core Lv.${core.level}`);
        }
      } else if (sel.kind === 'building') {
        const b = design.buildings.find((item) => item.id === sel.id);
        if (b) {
          setActiveTool({
            kind: 'building',
            buildingId: b.buildingId,
            versionId: b.versionId,
          });
          setPlacementRotation(b.rotation);
          const def = buildingMap.get(b.buildingId);
          showToast(`Picked ${def?.name ?? b.buildingId} ${b.versionId.toUpperCase()}`);
        }
      } else if (sel.kind === 'rail') {
        const r = design.rails.find((item) => item.id === sel.id);
        if (r) {
          setActiveTool({ kind: 'rail', railId: r.railId });
          showToast(`Picked ${r.railId}`);
        }
      }
    },
    [buildingMap, design.baseCores, design.buildings, design.rails, showToast]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Undo / Redo (2D Base Map only so Flow Planner / Item Graph stay non-destructive)
      if (mod && key === 'z' && !e.shiftKey) {
        if (activeView === 'map') {
          e.preventDefault();
          handleUndo();
        }
        return;
      }
      if ((mod && key === 'y') || (mod && e.shiftKey && key === 'z')) {
        if (activeView === 'map') {
          e.preventDefault();
          handleRedo();
        }
        return;
      }
      if (mod) return;

      // Shortcuts help popover
      if (e.key === '?') {
        e.preventDefault();
        setShowShortcuts((s) => !s);
        return;
      }

      // Escape: close help -> return to map -> cancel rail -> return to select -> clear selection & close panel
      if (e.key === 'Escape') {
        if (showShortcuts) {
          setShowShortcuts(false);
        } else if (activeView !== 'map') {
          setActiveView('map');
        } else if (railStartBuildingId) {
          setRailStartBuildingId(null);
        } else if (activeTool.kind !== 'select') {
          setActiveTool({ kind: 'select' });
        } else if (selection || hudPinnedOpen) {
          setSelection(null);
          setHudPinnedOpen(false);
        }
        return;
      }

      // I: Toggle Item Dependency Graph view
      if (key === 'i') {
        e.preventDefault();
        setActiveView((v) => (v === 'graph' ? 'map' : 'graph'));
        return;
      }

      // P: Toggle Production Flow Planner view
      if (key === 'p') {
        e.preventDefault();
        setActiveView((v) => (v === 'planner' ? 'map' : 'planner'));
        return;
      }

      if (activeView !== 'map') return;

      // Delete / Backspace selected entity
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
        e.preventDefault();
        handleDeleteSelection(selection);
        return;
      }

      // R: rotate selected building or reverse selected rail in Select mode, else rotate placement ghost
      if (key === 'r') {
        e.preventDefault();
        if (activeTool.kind === 'select' && selection?.kind === 'building') {
          handleRotateBuilding(selection.id);
        } else if (activeTool.kind === 'select' && selection?.kind === 'rail') {
          handleReverseRail(selection.id);
        } else {
          setPlacementRotation((r) => (((r + 90) % 360) as Rotation));
        }
        return;
      }

      // Q: Pipette / Eyedropper selected entity
      if (key === 'q' && selection) {
        e.preventDefault();
        handlePickToolFromSelection(selection);
        return;
      }

      // Arrow keys: nudge selected Core or Building by 1 grid tile
      if (
        selection &&
        (selection.kind === 'core' || selection.kind === 'building') &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault();
        const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        const dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        if (selection.kind === 'core') {
          const c = design.baseCores.find((item) => item.id === selection.id);
          if (c) handleMoveCore(c.id, c.x + dx, c.y + dy);
        } else {
          const b = design.buildings.find((item) => item.id === selection.id);
          if (b) handleMoveBuilding(b.id, b.x + dx, b.y + dy);
        }
        return;
      }

      // 1-4: Switch Floors F0-F3
      if (['1', '2', '3', '4'].includes(e.key)) {
        setActiveFloor(Number(e.key) - 1);
        return;
      }

      // F: Focus/Recenter on selected entity or Fit All
      if (key === 'f') {
        e.preventDefault();
        if (selection?.kind === 'core') {
          const c = design.baseCores.find((item) => item.id === selection.id);
          if (c) {
            requestFocusPoint(c.x + 0.5, c.y + 0.5, c.floor);
            return;
          }
        } else if (selection?.kind === 'building') {
          const b = design.buildings.find((item) => item.id === selection.id);
          if (b) {
            const def = buildingMap.get(b.buildingId);
            const pt = def ? getBuildingCenter(b, def) : { x: b.x + 0.5, y: b.y + 0.5 };
            requestFocusPoint(pt.x, pt.y, b.floor);
            return;
          }
        }
        requestFocusFitAll();
        return;
      }

      // G: Toggle Base Core Radii overlay
      if (key === 'g') {
        setOverlays((prev) => ({ ...prev, showCoreRadii: !prev.showCoreRadii }));
        return;
      }

      // H: Toggle Heat Map overlay
      if (key === 'h') {
        setOverlays((prev) => ({ ...prev, showHeatMap: !prev.showHeatMap }));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTool.kind,
    buildingMap,
    design.baseCores,
    design.buildings,
    design.rails,
    handleDeleteSelection,
    handleMoveBuilding,
    handleMoveCore,
    handlePickToolFromSelection,
    handleRedo,
    handleReverseRail,
    handleRotateBuilding,
    handleUndo,
    hudPinnedOpen,
    railStartBuildingId,
    requestFocusFitAll,
    requestFocusPoint,
    selection,
    activeView,
    showShortcuts,
    showToast,
  ]);

  const handleClickBuildingForRail = (buildingId: string) => {
    if (activeTool.kind !== 'rail') return;
    if (!railStartBuildingId) {
      setRailStartBuildingId(buildingId);
      return;
    }
    if (railStartBuildingId === buildingId) {
      setRailStartBuildingId(null);
      return;
    }
    const fromB = design.buildings.find((b) => b.id === railStartBuildingId);
    const fromRecipe = fromB?.recipeId
      ? catalog.recipes.find((r) => r.id === fromB.recipeId)
      : null;

    const newRail: PlacedRail = {
      id: uid('r'),
      railId: activeTool.railId,
      fromBuildingId: railStartBuildingId,
      toBuildingId: buildingId,
      itemId: fromRecipe?.outputs[0]?.itemId ?? null,
      floor: activeFloor,
      waypoints: [],
    };
    commitDesign((prev) => ({
      ...prev,
      rails: [...prev.rails, newRail],
    }));
    setRailStartBuildingId(null);
    setSelection({ kind: 'rail', id: newRail.id });
  };

  const handleImportDesign = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const res = validateDesignDocument(parsed);
      if (!res.ok || !res.data) {
        showToast(`Invalid design JSON: ${res.error}`);
        return;
      }
      commitDesign(() => res.data!);
      setActiveFloor(res.data.activeFloor ?? 0);
      setSelection(null);
      setTimeout(requestFocusFitAll, 0);
      showToast(`Loaded "${res.data.name}"`);
    } catch {
      showToast('Failed to parse design JSON file.');
    }
  };

  const handleImportCatalog = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const res = validateGameCatalog(parsed);
      if (!res.ok || !res.data) {
        showToast(`Invalid catalog JSON: ${res.error}`);
        return;
      }
      setCustomCatalog(res.data);
      saveCustomCatalogToLocalStorage(res.data);
      showToast(`Loaded custom catalog v${res.data.catalogVersion}`);
    } catch {
      showToast('Failed to parse catalog JSON file.');
    }
  };

  return (
    <div className="app-shell">
      <Toolbar
        baseName={design.name}
        activeFloor={activeFloor}
        overlays={overlays}
        isCustomCatalog={customCatalog !== null}
        showDependencyGraph={activeView === 'graph'}
        showFlowPlanner={activeView === 'planner'}
        onBaseNameChange={(name) => setDesign((p) => ({ ...p, name }))}
        onFloorChange={setActiveFloor}
        onToggleOverlay={(key) =>
          setOverlays((prev) => ({ ...prev, [key]: !prev[key] }))
        }
        onToggleDependencyGraph={() =>
          setActiveView((v) => (v === 'graph' ? 'map' : 'graph'))
        }
        onToggleFlowPlanner={() =>
          setActiveView((v) => (v === 'planner' ? 'map' : 'planner'))
        }
        onLoadSample={() => {
          commitDesign(() => createSampleMultiCoreDesign());
          setActiveFloor(0);
          setSelection(null);
          setTimeout(requestFocusFitAll, 0);
          showToast('Loaded Dual-Core sample base');
        }}
        onClearBase={() => {
          commitDesign(() => createEmptyDesign());
          setActiveFloor(0);
          setSelection(null);
          setTimeout(requestFocusFitAll, 0);
          showToast('Started new blank base');
        }}
        onExportDesign={() =>
          downloadJson(
            `${design.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`,
            design
          )
        }
        onImportDesign={handleImportDesign}
        onExportCatalog={() => downloadJson('star-rupture-catalog.json', catalog)}
        onImportCatalog={handleImportCatalog}
        onResetCatalog={() => {
          setCustomCatalog(null);
          saveCustomCatalogToLocalStorage(null);
          showToast('Restored bundled StarRupture catalog');
        }}
        onToggleShortcuts={() => setShowShortcuts((s) => !s)}
      />

      {toast && <div className="toast">{toast}</div>}

      {showShortcuts && (
        <div
          className="shortcuts-backdrop"
          onClick={() => setShowShortcuts(false)}
        >
          <div className="shortcuts-card" onClick={(e) => e.stopPropagation()}>
            <div className="shortcuts-header">
              <strong>Keyboard Shortcuts</strong>
              <button
                type="button"
                className="btn-chip"
                onClick={() => setShowShortcuts(false)}
              >
                Close (Esc)
              </button>
            </div>
            <div className="shortcuts-list">
              <div><kbd>Delete</kbd> / <kbd>Backspace</kbd><span>Delete selected Core, Building, or Rail</span></div>
              <div><kbd>R</kbd><span>Rotate Building / Reverse Rail direction</span></div>
              <div><kbd>Q</kbd><span>Pipette (copy selected item as active tool)</span></div>
              <div><kbd>↑ ↓ ← →</kbd><span>Nudge selected Core or Building by 1 tile</span></div>
              <div><kbd>Ctrl+Z</kbd> / <kbd>Ctrl+Y</kbd><span>Undo / Redo layout change</span></div>
              <div><kbd>1</kbd> – <kbd>4</kbd><span>Switch Floor (F0 – F3)</span></div>
              <div><kbd>F</kbd><span>Recenter / Focus selected item (or Fit All)</span></div>
              <div><kbd>G</kbd> / <kbd>H</kbd><span>Toggle Core Radii / Heat Map overlay</span></div>
              <div><kbd>I</kbd><span>Toggle Item Dependency Graph explorer</span></div>
              <div><kbd>P</kbd><span>Toggle Production Flow Planner</span></div>
              <div><kbd>Esc</kbd><span>Cancel tool / Close overlay / Return to Select / Deselect</span></div>
              <div><kbd>?</kbd><span>Toggle this shortcuts guide</span></div>
            </div>
          </div>
        </div>
      )}

      {activeView === 'graph' ? (
        <DependencyGraphView
          catalog={catalog}
          initialItemId={graphInitialItemId}
          onClose={() => setActiveView('map')}
        />
      ) : activeView === 'planner' ? (
        <FlowPlannerView
          catalog={catalog}
          onClose={() => setActiveView('map')}
          onNotify={showToast}
        />
      ) : (
      <main className={`workspace ${selection || hudPinnedOpen ? 'panel-open' : ''}`}>
        <BuildPalette
          catalog={catalog}
          activeTool={activeTool}
          onSelectTool={(t) => {
            setActiveTool(t);
            setRailStartBuildingId(null);
          }}
        />

        <div className="canvas-stage">
          {!selection && !hudPinnedOpen && (
            <button
              type="button"
              className={`floating-status-pill ${
                metrics.cores.some((c) => c.status === 'overheated')
                  ? 'status-overheated'
                  : metrics.cores.some((c) => c.status === 'critical')
                  ? 'status-critical'
                  : metrics.cores.some((c) => c.status === 'warning')
                  ? 'status-warning'
                  : 'status-ok'
              }`}
              onClick={() => setHudPinnedOpen(true)}
              title="Open Base Thermal & Production Overview"
            >
              <span>
                Cores: {metrics.cores.length} (Max{' '}
                {metrics.cores.length > 0
                  ? Math.max(...metrics.cores.map((c) => c.utilizationPercent)).toFixed(0)
                  : 0}
                % Heat)
              </span>
              <span>·</span>
              <span>
                {metrics.power.netMW >= 0 ? '+' : ''}
                {metrics.power.netMW} MW
              </span>
              {metrics.rails.some((r) => r.status === 'bottleneck') && (
                <>
                  <span>·</span>
                  <span className="neg-text">
                    {metrics.rails.filter((r) => r.status === 'bottleneck').length} Rail
                    Bottleneck
                  </span>
                </>
              )}
            </button>
          )}

          <GridCanvas
            design={design}
            catalog={catalog}
            metrics={metrics}
            activeFloor={activeFloor}
            activeTool={activeTool}
            placementRotation={placementRotation}
            selection={selection}
            overlays={overlays}
            railStartBuildingId={railStartBuildingId}
            focusRequest={focusRequest}
            onSelect={(sel) => {
              setSelection(sel);
              if (sel === null) setHudPinnedOpen(false);
            }}
            onChangeFloor={setActiveFloor}
            onPlaceCore={handlePlaceCore}
            onPlaceBuilding={handlePlaceBuilding}
            onMoveCore={handleMoveCore}
            onMoveBuilding={handleMoveBuilding}
            onClickBuildingForRail={handleClickBuildingForRail}
            onRotateBuilding={handleRotateBuilding}
            onUpdateCoreLevel={(id, level) =>
              commitDesign((prev) => ({
                ...prev,
                baseCores: prev.baseCores.map((c) =>
                  c.id === id ? { ...c, level } : c
                ),
              }))
            }
            onUpdateBuildingVersion={(id, versionId) =>
              commitDesign((prev) => ({
                ...prev,
                buildings: prev.buildings.map((b) =>
                  b.id === id ? { ...b, versionId } : b
                ),
              }))
            }
            onUpdateBuildingRecipe={(id, recipeId) => {
              commitDesign((prev) => ({
                ...prev,
                buildings: prev.buildings.map((b) =>
                  b.id === id ? { ...b, recipeId } : b
                ),
              }));
              const rec = recipeId
                ? catalog.recipes.find((r) => r.id === recipeId)
                : null;
              const outId = rec?.outputs[0]?.itemId;
              const itemName = outId
                ? catalog.items.find((i) => i.id === outId)?.name ?? outId
                : null;
              showToast(itemName ? `Crafting ${itemName}` : 'Set workstation to Idle');
            }}
            onUpgradeRail={(id, railId) => {
              commitDesign((prev) => ({
                ...prev,
                rails: prev.rails.map((r) => (r.id === id ? { ...r, railId } : r)),
              }));
              showToast('Upgraded rail tier');
            }}
            onReverseRail={handleReverseRail}
            onPickTool={handlePickToolFromSelection}
            onDeleteEntity={handleDeleteSelection}
          />
        </div>

        {(selection || hudPinnedOpen) && (
          <aside className="panel hud-panel">
            <div className="hud-panel-topbar">
              <span>{selection ? 'Selected Item' : 'Base Overview'}</span>
              <button
                type="button"
                className="btn-chip"
                onClick={() => {
                  setSelection(null);
                  setHudPinnedOpen(false);
                }}
              >
                Close (Esc)
              </button>
            </div>
          <InspectorPanel
            selection={selection}
            catalog={catalog}
            metrics={metrics}
            cores={design.baseCores}
            buildings={design.buildings}
            rails={design.rails}
            onUpdateCore={(id, patch) =>
              commitDesign((prev) => ({
                ...prev,
                baseCores: prev.baseCores.map((c) =>
                  c.id === id ? { ...c, ...patch } : c
                ),
              }))
            }
            onDeleteCore={(id) => handleDeleteSelection({ kind: 'core', id })}
            onUpdateBuilding={(id, patch) => {
              if (
                patch.x !== undefined ||
                patch.y !== undefined ||
                patch.floor !== undefined
              ) {
                const existing = design.buildings.find((b) => b.id === id);
                if (!existing) return;
                handleMoveBuilding(
                  id,
                  patch.x ?? existing.x,
                  patch.y ?? existing.y,
                  patch.floor ?? existing.floor
                );
                return;
              }
              commitDesign((prev) => ({
                ...prev,
                buildings: prev.buildings.map((b) =>
                  b.id === id ? { ...b, ...patch } : b
                ),
              }));
            }}
            onRotateBuilding={handleRotateBuilding}
            onDeleteBuilding={(id) =>
              handleDeleteSelection({ kind: 'building', id })
            }
            onUpdateRail={(id, patch) =>
              commitDesign((prev) => ({
                ...prev,
                rails: prev.rails.map((r) =>
                  r.id === id ? { ...r, ...patch } : r
                ),
              }))
            }
            onReverseRail={handleReverseRail}
            onDeleteRail={(id) => handleDeleteSelection({ kind: 'rail', id })}
            onFocusPoint={requestFocusPoint}
            onOpenItemGraph={(itemId) => {
              setGraphInitialItemId(itemId);
              setActiveView('graph');
            }}
          />

          <ThermalHud
            metrics={metrics}
            catalog={catalog}
            selectedCoreId={selection?.kind === 'core' ? selection.id : null}
            onSelectCore={(coreId) => setSelection({ kind: 'core', id: coreId })}
          />

          <ProductionPanel
            metrics={metrics}
            catalog={catalog}
            onUpgradeRail={(placedRailId, nextRailId) => {
              commitDesign((prev) => ({
                ...prev,
                rails: prev.rails.map((r) =>
                  r.id === placedRailId ? { ...r, railId: nextRailId } : r
                ),
              }));
              showToast('Upgraded rail tier');
            }}
            onSelectRail={(placedRailId) =>
              setSelection({ kind: 'rail', id: placedRailId })
            }
          />
        </aside>
        )}
      </main>
      )}
    </div>
  );
};
