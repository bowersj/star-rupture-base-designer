import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, ZoomIn, ZoomOut } from 'lucide-react';
import {
  getBuildingBounds,
  getBuildingCenter,
  getPerimeterAnchor,
  getRotatedFootprint,
  hasBuildingCollision,
} from '../engine/gridGeometry';
import type { BuildingDefinition, GameCatalog } from '../types/catalog';
import type { BaseDesignDocument, Rotation } from '../types/design';
import type { SimulationMetrics } from '../types/simulation';
import type { ActiveTool } from './BuildPalette';
import {
  BuildingIcon,
  BuildingIconGlyph,
  ItemIcon,
  ItemIconGlyph,
} from './GameIcons';
import type { Selection } from './InspectorPanel';
import type { OverlayOptions } from './Toolbar';

export interface FocusRequest {
  kind: 'fit-all' | 'point';
  x?: number;
  y?: number;
  key: number;
}

interface GridCanvasProps {
  design: BaseDesignDocument;
  catalog: GameCatalog;
  metrics: SimulationMetrics;
  activeFloor: number;
  activeTool: ActiveTool;
  placementRotation: Rotation;
  selection: Selection;
  overlays: OverlayOptions;
  railStartBuildingId: string | null;
  focusRequest: FocusRequest | null;
  onSelect: (sel: Selection) => void;
  onChangeFloor: (floor: number) => void;
  onPlaceCore: (x: number, y: number, level: number) => void;
  onPlaceBuilding: (x: number, y: number, buildingId: string, versionId: string) => void;
  onMoveCore: (id: string, x: number, y: number) => void;
  onMoveBuilding: (id: string, x: number, y: number) => void;
  onClickBuildingForRail: (buildingId: string) => void;
  onRotateBuilding: (id: string) => void;
  onUpdateCoreLevel: (id: string, level: number) => void;
  onUpdateBuildingVersion: (id: string, versionId: string) => void;
  onUpdateBuildingRecipe: (id: string, recipeId: string | null) => void;
  onUpgradeRail: (id: string, railId: string) => void;
  onReverseRail: (id: string) => void;
  onPickTool: (sel: NonNullable<Selection>) => void;
  onDeleteEntity: (sel: NonNullable<Selection>) => void;
}

const TILE_PX = 28;
const MAJOR_STEP = 8;

const CORE_STATUS_COLORS = {
  ok: { stroke: '#22d3ee', fill: 'rgba(34, 211, 238, 0.08)' },
  warning: { stroke: '#f59e0b', fill: 'rgba(245, 158, 11, 0.14)' },
  critical: { stroke: '#f97316', fill: 'rgba(249, 115, 22, 0.18)' },
  overheated: { stroke: '#ef4444', fill: 'rgba(239, 68, 68, 0.24)' },
};

const RAIL_STATUS_COLORS = {
  ok: '#38bdf8',
  'near-limit': '#f59e0b',
  bottleneck: '#ef4444',
};

export const GridCanvas: React.FC<GridCanvasProps> = ({
  design,
  catalog,
  metrics,
  activeFloor,
  activeTool,
  placementRotation,
  selection,
  overlays,
  railStartBuildingId,
  focusRequest,
  onSelect,
  onChangeFloor,
  onPlaceCore,
  onPlaceBuilding,
  onMoveCore,
  onMoveBuilding,
  onClickBuildingForRail,
  onRotateBuilding,
  onUpdateCoreLevel,
  onUpdateBuildingVersion,
  onUpdateBuildingRecipe,
  onUpgradeRail,
  onReverseRail,
  onPickTool,
  onDeleteEntity,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.85);
  const [pan, setPan] = useState({ x: 420, y: 300 });
  const [isPanning, setIsPanning] = useState(false);
  const isPointerDownRef = useRef(false);
  const didDragRef = useRef(false);
  const panOriginRef = useRef({ mx: 0, my: 0, px: 0, py: 0 });
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);
  const [hoveredEntity, setHoveredEntity] = useState<{
    kind: 'core' | 'building' | 'rail';
    id: string;
  } | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    kind: 'core' | 'building' | 'rail';
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const [recenterTarget, setRecenterTarget] = useState<string>('fit-all');

  type DragState = {
    kind: 'core' | 'building';
    id: string;
    startMx: number;
    startMy: number;
    offsetX: number;
    offsetY: number;
    currentX: number;
    currentY: number;
    active: boolean;
  };
  const dragRef = useRef<DragState | null>(null);
  const [dragPreview, setDragPreview] = useState<DragState | null>(null);

  const buildingMap = useMemo(
    () => new Map<string, BuildingDefinition>(catalog.buildings.map((b) => [b.id, b])),
    [catalog.buildings]
  );
  const coreLevelMap = useMemo(
    () => new Map(catalog.baseCoreLevels.map((l) => [l.level, l])),
    [catalog.baseCoreLevels]
  );
  const coreMetricMap = useMemo(
    () => new Map(metrics.cores.map((c) => [c.coreId, c])),
    [metrics.cores]
  );
  const railMetricMap = useMemo(
    () => new Map(metrics.rails.map((r) => [r.placedRailId, r])),
    [metrics.rails]
  );
  const buildingRateMap = useMemo(
    () => new Map(metrics.production.buildingRates.map((r) => [r.placedBuildingId, r])),
    [metrics.production.buildingRates]
  );
  const itemNameMap = useMemo(
    () => new Map(catalog.items.map((i) => [i.id, i.name])),
    [catalog.items]
  );
  const recipeNameMap = useMemo(
    () => new Map(catalog.recipes.map((r) => [r.id, r.name])),
    [catalog.recipes]
  );
  const unshieldedSet = useMemo(
    () => new Set(metrics.unshieldedBuildingIds),
    [metrics.unshieldedBuildingIds]
  );
  const overlappingSet = useMemo(() => {
    const s = new Set<string>();
    for (const c of metrics.cores) {
      for (const bid of c.overlappingBuildingIds) s.add(bid);
    }
    return s;
  }, [metrics.cores]);

  const centerOnGridPoint = useCallback(
    (gx: number, gy: number, nextZoom?: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      const vw = rect ? rect.width : 900;
      const vh = rect ? rect.height : 600;
      const z = nextZoom ?? zoom;
      if (nextZoom !== undefined) setZoom(z);
      setPan({
        x: Math.round(vw / 2 - gx * TILE_PX * z),
        y: Math.round(vh / 2 - gy * TILE_PX * z),
      });
    },
    [zoom]
  );

  const fitAllEntities = useCallback(() => {
    const points: Array<{ x: number; y: number }> = [];
    for (const c of design.baseCores) {
      points.push({ x: c.x + 0.5, y: c.y + 0.5 });
    }
    for (const b of design.buildings) {
      const def = buildingMap.get(b.buildingId);
      if (def) {
        points.push(getBuildingCenter(b, def));
      } else {
        points.push({ x: b.x + 0.5, y: b.y + 0.5 });
      }
    }
    if (points.length === 0) {
      centerOnGridPoint(0, 0, 1);
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const rect = containerRef.current?.getBoundingClientRect();
    const vw = rect ? rect.width : 900;
    const vh = rect ? rect.height : 600;
    const spanX = Math.max(24, maxX - minX + 20) * TILE_PX;
    const spanY = Math.max(18, maxY - minY + 16) * TILE_PX;
    const fitZoom = Math.max(0.35, Math.min(1.15, Math.min(vw / spanX, vh / spanY)));
    centerOnGridPoint(cx, cy, Math.round(fitZoom * 100) / 100);
  }, [design.baseCores, design.buildings, buildingMap, centerOnGridPoint]);

  // Center once on initial mount
  const didInitRef = useRef(false);
  useEffect(() => {
    if (!didInitRef.current) {
      didInitRef.current = true;
      fitAllEntities();
    }
  }, [fitAllEntities]);

  // Respond to external focus requests (e.g. Inspector Focus or Sample load)
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.kind === 'fit-all') {
      fitAllEntities();
    } else if (
      focusRequest.kind === 'point' &&
      typeof focusRequest.x === 'number' &&
      typeof focusRequest.y === 'number'
    ) {
      centerOnGridPoint(focusRequest.x, focusRequest.y);
    }
  }, [focusRequest, fitAllEntities, centerOnGridPoint]);

  const handleRecenterToValue = (targetVal: string) => {
    setRecenterTarget(targetVal);
    if (targetVal === 'fit-all') {
      fitAllEntities();
      return;
    }
    if (targetVal === 'origin') {
      centerOnGridPoint(0, 0, 1);
      return;
    }
    if (targetVal.startsWith('core:')) {
      const id = targetVal.slice(5);
      const core = design.baseCores.find((c) => c.id === id);
      if (core) {
        if (core.floor !== activeFloor) onChangeFloor(core.floor);
        centerOnGridPoint(core.x + 0.5, core.y + 0.5, Math.max(zoom, 0.85));
        onSelect({ kind: 'core', id: core.id });
      }
      return;
    }
    if (targetVal.startsWith('building:')) {
      const id = targetVal.slice(9);
      const b = design.buildings.find((item) => item.id === id);
      if (b) {
        const def = buildingMap.get(b.buildingId);
        const pt = def ? getBuildingCenter(b, def) : { x: b.x + 0.5, y: b.y + 0.5 };
        if (b.floor !== activeFloor) onChangeFloor(b.floor);
        centerOnGridPoint(pt.x, pt.y, Math.max(zoom, 1.0));
        onSelect({ kind: 'building', id: b.id });
      }
    }
  };

  const clientToGrid = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const gx = Math.floor((clientX - rect.left - pan.x) / (TILE_PX * zoom));
    const gy = Math.floor((clientY - rect.top - pan.y) / (TILE_PX * zoom));
    return { x: gx, y: gy };
  };

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setContextMenu(null);
      const rect = el.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;
      const prevZoom = zoomRef.current;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextZoom = Math.max(
        0.25,
        Math.min(2.5, Math.round(prevZoom * factor * 100) / 100)
      );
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

  const openContextMenu = (
    e: React.MouseEvent,
    kind: 'core' | 'building' | 'rail',
    id: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = containerRef.current?.getBoundingClientRect();
    const x = rect ? e.clientX - rect.left : e.clientX;
    const y = rect ? e.clientY - rect.top : e.clientY;
    setContextMenu({ kind, id, x, y });
  };

  useEffect(() => {
    if (!contextMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [contextMenu]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (contextMenu) setContextMenu(null);
    if (e.button === 0 || e.button === 1) {
      isPointerDownRef.current = true;
      didDragRef.current = false;
      panOriginRef.current = { mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y };
      if (e.button === 1) {
        e.preventDefault();
        setIsPanning(true);
        didDragRef.current = true;
        try {
          containerRef.current?.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if capture is unavailable
        }
      }
    }
  };

  const startEntityDrag = (
    e: React.PointerEvent<SVGGElement>,
    kind: 'core' | 'building',
    id: string,
    entityX: number,
    entityY: number
  ) => {
    if (e.button !== 0 || activeTool.kind !== 'select') return;
    e.preventDefault();
    e.stopPropagation();
    const cell = clientToGrid(e.clientX, e.clientY);
    if (!cell) return;
    didDragRef.current = false;
    dragRef.current = {
      kind,
      id,
      startMx: e.clientX,
      startMy: e.clientY,
      offsetX: cell.x - entityX,
      offsetY: cell.y - entityY,
      currentX: entityX,
      currentY: entityY,
      active: false,
    };
    try {
      // Do not capture pointer yet — wait until drag threshold (>4px) is crossed
      // so quick clicks still target the clicked <g> element cleanly.
    } catch {
      // Ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      setPointerPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }

    if (dragRef.current) {
      const d = dragRef.current;
      const moved = Math.hypot(e.clientX - d.startMx, e.clientY - d.startMy);
      if (d.active || moved > 4) {
        const cell = clientToGrid(e.clientX, e.clientY);
        if (cell) {
          if (!d.active) {
            try {
              containerRef.current?.setPointerCapture(e.pointerId);
            } catch {
              // Ignore if capture is unavailable
            }
          }
          d.active = true;
          didDragRef.current = true;
          d.currentX = cell.x - d.offsetX;
          d.currentY = cell.y - d.offsetY;
          setDragPreview({ ...d });
          setHoverCell(cell);
        }
      }
      return;
    }

    if (isPointerDownRef.current) {
      const dx = e.clientX - panOriginRef.current.mx;
      const dy = e.clientY - panOriginRef.current.my;
      if (isPanning || Math.hypot(dx, dy) > 4) {
        if (!isPanning) {
          setIsPanning(true);
          didDragRef.current = true;
          try {
            containerRef.current?.setPointerCapture(e.pointerId);
          } catch {
            // Ignore if capture is unavailable
          }
        }
        setPan({ x: panOriginRef.current.px + dx, y: panOriginRef.current.py + dy });
        return;
      }
    }
    setHoverCell(clientToGrid(e.clientX, e.clientY));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      if (containerRef.current?.hasPointerCapture(e.pointerId)) {
        containerRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (dragRef.current) {
      const d = dragRef.current;
      dragRef.current = null;
      setDragPreview(null);
      if (d.active) {
        const cell = clientToGrid(e.clientX, e.clientY);
        const finalX = cell ? cell.x - d.offsetX : d.currentX;
        const finalY = cell ? cell.y - d.offsetY : d.currentY;
        if (d.kind === 'core') {
          onMoveCore(d.id, finalX, finalY);
          onSelect({ kind: 'core', id: d.id });
        } else {
          onMoveBuilding(d.id, finalX, finalY);
          onSelect({ kind: 'building', id: d.id });
        }
      } else {
        onSelect({ kind: d.kind, id: d.id });
      }
    }
    isPointerDownRef.current = false;
    if (isPanning) setIsPanning(false);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      if (containerRef.current?.hasPointerCapture(e.pointerId)) {
        containerRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    dragRef.current = null;
    setDragPreview(null);
    isPointerDownRef.current = false;
    setIsPanning(false);
  };

  const handleClickCapture = (e: React.MouseEvent) => {
    if (didDragRef.current) {
      e.stopPropagation();
      didDragRef.current = false;
    }
  };

  const handleCanvasClick = (e: React.MouseEvent) => {
    if (isPanning) return;
    const cell = clientToGrid(e.clientX, e.clientY);
    if (!cell) return;

    if (activeTool.kind === 'core') {
      onPlaceCore(cell.x, cell.y, activeTool.level);
      return;
    }
    if (activeTool.kind === 'building') {
      onPlaceBuilding(cell.x, cell.y, activeTool.buildingId, activeTool.versionId);
      return;
    }
    if (activeTool.kind === 'select') {
      onSelect(null);
    }
  };

  // Ghost preview collision check (unbounded infinite grid)
  const ghostPreview = useMemo(() => {
    if (!hoverCell) return null;
    if (activeTool.kind === 'core') {
      const lvl = coreLevelMap.get(activeTool.level);
      return {
        kind: 'core' as const,
        x: hoverCell.x,
        y: hoverCell.y,
        radius: lvl?.radius ?? 24,
        valid: true,
      };
    }
    if (activeTool.kind === 'building') {
      const def = buildingMap.get(activeTool.buildingId);
      if (!def) return null;
      const fp = getRotatedFootprint(def, placementRotation, activeTool.versionId);
      const collides = hasBuildingCollision(
        { x: hoverCell.x, y: hoverCell.y, width: fp.width, height: fp.height },
        activeFloor,
        design.buildings,
        buildingMap
      );
      return {
        kind: 'building' as const,
        x: hoverCell.x,
        y: hoverCell.y,
        width: fp.width,
        height: fp.height,
        label: def.name,
        valid: !collides,
      };
    }
    return null;
  }, [
    hoverCell,
    activeTool,
    coreLevelMap,
    buildingMap,
    placementRotation,
    design.buildings,
    activeFloor,
  ]);

  const placedBuildingMap = useMemo(
    () => new Map(design.buildings.map((b) => [b.id, b])),
    [design.buildings]
  );

  const floorBuildings = design.buildings.filter((b) => b.floor === activeFloor);
  const lowerFloorBuildings = design.buildings.filter((b) => b.floor < activeFloor);
  const floorRails = design.rails.filter((r) => r.floor === activeFloor);

  const minorTilePx = TILE_PX * zoom;
  const majorTilePx = TILE_PX * MAJOR_STEP * zoom;

  return (
    <div
      ref={containerRef}
      className={`canvas-viewport ${isPanning ? 'panning' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={() => {
        if (!dragRef.current && !isPointerDownRef.current) {
          setHoverCell(null);
          setHoveredEntity(null);
          setPointerPos(null);
        }
      }}
      onClickCapture={handleClickCapture}
      onClick={handleCanvasClick}
    >
      <div
        className="canvas-controls"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <select
          className="recenter-select"
          value={recenterTarget}
          onChange={(e) => handleRecenterToValue(e.target.value)}
          aria-label="Recenter Target"
        >
          <option value="fit-all">Fit Entire Base</option>
          <option value="origin">Origin (0, 0)</option>
          {design.baseCores.length > 0 && (
            <optgroup label="Base Cores">
              {design.baseCores.map((c) => (
                <option key={c.id} value={`core:${c.id}`}>
                  {c.label} (Lv.{c.level}) [{c.x}, {c.y}]
                </option>
              ))}
            </optgroup>
          )}
          {design.buildings.length > 0 && (
            <optgroup label="Buildings">
              {design.buildings.map((b) => {
                const def = buildingMap.get(b.buildingId);
                return (
                  <option key={b.id} value={`building:${b.id}`}>
                    {def?.name ?? b.buildingId} {b.versionId.toUpperCase()} [{b.x}, {b.y}]
                  </option>
                );
              })}
            </optgroup>
          )}
        </select>
        <button
          type="button"
          className="recenter-btn"
          onClick={() => handleRecenterToValue(recenterTarget)}
          title="Recenter on selected target"
        >
          <Crosshair size={14} /> Recenter
        </button>

        <span className="controls-divider" />

        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.15) * 100) / 100))}
          title="Zoom In"
        >
          <ZoomIn size={15} />
        </button>
        <span className="zoom-label">{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.25, Math.round((z - 0.15) * 100) / 100))}
          title="Zoom Out"
        >
          <ZoomOut size={15} />
        </button>
      </div>

      <div className="canvas-hint">
        {hoverCell && (
          <span className="coord-pill">
            X:{hoverCell.x} Y:{hoverCell.y}
          </span>
        )}
        <span>
          {activeTool.kind === 'rail'
            ? railStartBuildingId
              ? 'Click a destination building to finish rail connection (Esc to cancel)'
              : 'Click a source building to start a rail'
            : activeTool.kind === 'building'
            ? 'Click grid to place · Press R to rotate · Drag to pan'
            : activeTool.kind === 'core'
            ? 'Click grid to place Base Core · Drag to pan'
            : 'Infinite Grid · Drag Core/Building to move · Drag empty grid to pan · Scroll to zoom'}
        </span>
      </div>

      <svg className="grid-svg" width="100%" height="100%">
        <defs>
          <pattern
            id="sr-grid-minor"
            x={pan.x % minorTilePx}
            y={pan.y % minorTilePx}
            width={minorTilePx}
            height={minorTilePx}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M ${minorTilePx} 0 L 0 0 0 ${minorTilePx}`}
              fill="none"
              stroke="rgba(148, 163, 184, 0.1)"
              strokeWidth="1"
            />
          </pattern>
          <pattern
            id="sr-grid-major"
            x={pan.x % majorTilePx}
            y={pan.y % majorTilePx}
            width={majorTilePx}
            height={majorTilePx}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M ${majorTilePx} 0 L 0 0 0 ${majorTilePx}`}
              fill="none"
              stroke="rgba(148, 163, 184, 0.2)"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        {/* Infinite background grid */}
        <rect width="100%" height="100%" fill="#0b1120" />
        <rect width="100%" height="100%" fill="url(#sr-grid-minor)" />
        <rect width="100%" height="100%" fill="url(#sr-grid-major)" />

        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Subtle Origin (0,0) crosshair */}
          <line
            x1={-16}
            y1={0}
            x2={16}
            y2={0}
            stroke="rgba(34, 211, 238, 0.35)"
            strokeWidth={1.5}
          />
          <line
            x1={0}
            y1={-16}
            x2={0}
            y2={16}
            stroke="rgba(34, 211, 238, 0.35)"
            strokeWidth={1.5}
          />

          {/* Lower floor silhouettes */}
          {lowerFloorBuildings.map((b) => {
            const def = buildingMap.get(b.buildingId);
            if (!def) return null;
            const bounds = getBuildingBounds(b, def);
            return (
              <rect
                key={`ghost-${b.id}`}
                x={bounds.x * TILE_PX + 2}
                y={bounds.y * TILE_PX + 2}
                width={bounds.width * TILE_PX - 4}
                height={bounds.height * TILE_PX - 4}
                rx={4}
                fill="rgba(148, 163, 184, 0.08)"
                stroke="rgba(148, 163, 184, 0.2)"
                strokeDasharray="3 3"
              />
            );
          })}

          {/* Base Core Coverage Radius Rings */}
          {overlays.showCoreRadii &&
            design.baseCores.map((core) => {
              const lvl = coreLevelMap.get(core.level);
              const metric = coreMetricMap.get(core.id);
              const radiusPx = (lvl?.radius ?? 24) * TILE_PX;
              const style = CORE_STATUS_COLORS[metric?.status ?? 'ok'];
              const cx = (core.x + 0.5) * TILE_PX;
              const cy = (core.y + 0.5) * TILE_PX;
              return (
                <circle
                  key={`ring-${core.id}`}
                  cx={cx}
                  cy={cy}
                  r={radiusPx}
                  fill={style.fill}
                  stroke={style.stroke}
                  strokeWidth={metric?.status === 'overheated' ? 2.5 : 1.5}
                  strokeDasharray={metric?.status === 'ok' ? '6 4' : undefined}
                  className={metric?.status === 'overheated' ? 'pulse-ring' : undefined}
                  pointerEvents="none"
                />
              );
            })}

          {/* Rails */}
          {floorRails.map((rail) => {
            const fromB = placedBuildingMap.get(rail.fromBuildingId);
            const toB = placedBuildingMap.get(rail.toBuildingId);
            if (!fromB || !toB) return null;
            const fromDef = buildingMap.get(fromB.buildingId);
            const toDef = buildingMap.get(toB.buildingId);
            if (!fromDef || !toDef) return null;

            const fromBounds = getBuildingBounds(fromB, fromDef);
            const toBounds = getBuildingBounds(toB, toDef);
            const fromCenter = getBuildingCenter(fromB, fromDef);
            const toCenter = getBuildingCenter(toB, toDef);
            const waypointPts = (rail.waypoints ?? []).map((w) => ({
              x: w.x + 0.5,
              y: w.y + 0.5,
            }));
            const firstTarget = waypointPts[0] ?? toCenter;
            const lastTarget =
              waypointPts[waypointPts.length - 1] ?? fromCenter;

            const startPt = getPerimeterAnchor(
              fromBounds,
              firstTarget,
              fromB.buildingId === 'rail-connector-circle'
            );
            const endPt = getPerimeterAnchor(
              toBounds,
              lastTarget,
              toB.buildingId === 'rail-connector-circle'
            );
            const pts = [startPt, ...waypointPts, endPt];
            const pathD = pts
              .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x * TILE_PX} ${p.y * TILE_PX}`)
              .join(' ');

            const metric = railMetricMap.get(rail.id);
            const railDef = catalog.rails.find((r) => r.id === rail.railId);
            const color = metric
              ? RAIL_STATUS_COLORS[metric.status]
              : railDef?.color ?? '#38bdf8';
            const isSelected = selection?.kind === 'rail' && selection.id === rail.id;
            const isHovered =
              hoveredEntity?.kind === 'rail' && hoveredEntity.id === rail.id;
            const chevronCount =
              !railDef || (!railDef.isMultiRail && railDef.speedPerMinute <= 120)
                ? 1
                : !railDef.isMultiRail && railDef.speedPerMinute <= 240
                ? 2
                : 3;

            // Compute evenly spaced directional chevron clusters per segment
            const chevronClusters: Array<{ x: number; y: number; angle: number }> = [];
            for (let i = 0; i < pts.length - 1; i++) {
              const ax = pts[i].x * TILE_PX;
              const ay = pts[i].y * TILE_PX;
              const bx = pts[i + 1].x * TILE_PX;
              const by = pts[i + 1].y * TILE_PX;
              const dx = bx - ax;
              const dy = by - ay;
              const len = Math.hypot(dx, dy);
              if (len < 24) continue;
              const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
              const numClusters = Math.max(1, Math.floor(len / 160));
              for (let c = 1; c <= numClusters; c++) {
                const t = c / (numClusters + 1);
                chevronClusters.push({
                  x: ax + dx * t,
                  y: ay + dy * t,
                  angle,
                });
              }
            }

            const mid = pts[Math.floor(pts.length / 2)];
            const prev = pts[Math.max(0, Math.floor(pts.length / 2) - 1)];
            const labelX = ((mid.x + prev.x) / 2) * TILE_PX;
            const labelY = ((mid.y + prev.y) / 2) * TILE_PX;

            return (
              <g
                key={rail.id}
                onPointerEnter={() => setHoveredEntity({ kind: 'rail', id: rail.id })}
                onPointerLeave={() =>
                  setHoveredEntity((prevH) =>
                    prevH?.kind === 'rail' && prevH.id === rail.id ? null : prevH
                  )
                }
                onContextMenu={(e) => openContextMenu(e, 'rail', rail.id)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect({ kind: 'rail', id: rail.id });
                }}
                style={{ cursor: 'pointer' }}
              >
                {/* Wide invisible hit target for easy rail hovering/clicking */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                />
                <path
                  d={pathD}
                  fill="none"
                  stroke={color}
                  strokeWidth={
                    isSelected || isHovered ? 5 : railDef?.isMultiRail ? 4 : 2.5
                  }
                  strokeDasharray={railDef?.isMultiRail ? '8 3' : undefined}
                  opacity={isHovered || isSelected ? 1 : 0.88}
                />

                {/* Directional Chevrons: > (v1), >> (v2), >>> (v3 / Multirail) */}
                {chevronClusters.map((cl, idx) => {
                  const spacing = 5.5;
                  const totalW = (chevronCount - 1) * spacing;
                  return (
                    <g
                      key={idx}
                      transform={`translate(${cl.x}, ${cl.y}) rotate(${cl.angle})`}
                      pointerEvents="none"
                    >
                      <rect
                        x={-totalW / 2 - 5}
                        y={-6.5}
                        width={totalW + 10}
                        height={13}
                        rx={3.5}
                        fill="#0b1120"
                        fillOpacity={0.92}
                        stroke={color}
                        strokeWidth={0.9}
                      />
                      {Array.from({ length: chevronCount }).map((_, ci) => {
                        const ox = -totalW / 2 + ci * spacing;
                        return (
                          <polyline
                            key={ci}
                            points={`${ox - 2.2},-3.6 ${ox + 2.2},0 ${ox - 2.2},3.6`}
                            fill="none"
                            stroke={color}
                            strokeWidth={1.8}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        );
                      })}
                    </g>
                  );
                })}

                {(overlays.showRailSpeeds || isHovered || isSelected) && metric && (
                  <g transform={`translate(${labelX}, ${labelY - 18})`} pointerEvents="none">
                    <rect
                      x={-34}
                      y={-10}
                      width={68}
                      height={20}
                      rx={4}
                      fill="#0f172a"
                      stroke={color}
                      strokeWidth={1.2}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#f8fafc"
                      fontSize={10}
                      fontWeight={600}
                    >
                      {metric.requiredItemsPerMin}/{metric.maxCapacityPerMin}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Placed Buildings on active floor */}
          {floorBuildings.map((b) => {
            const def = buildingMap.get(b.buildingId);
            if (!def) return null;
            const version =
              def.versions.find((v) => v.versionId === b.versionId) ??
              def.versions[0];
            const bounds = getBuildingBounds(b, def);
            const isSelected =
              selection?.kind === 'building' && selection.id === b.id;
            const isRailSource = railStartBuildingId === b.id;
            const isUnshielded = unshieldedSet.has(b.id);
            const isOverlapping = overlappingSet.has(b.id);

            const fillColor = overlays.showHeatMap
              ? version.coolingBonus
                ? '#0891b2'
                : version.heatLoad >= 250
                ? '#dc2626'
                : version.heatLoad >= 80
                ? '#ea580c'
                : version.heatLoad > 0
                ? '#ca8a04'
                : '#334155'
              : def.color ?? '#475569';

            return (
              <g
                key={b.id}
                opacity={
                  dragPreview?.active &&
                  dragPreview.kind === 'building' &&
                  dragPreview.id === b.id
                    ? 0.35
                    : 1
                }
                onPointerEnter={() =>
                  setHoveredEntity({ kind: 'building', id: b.id })
                }
                onPointerLeave={() =>
                  setHoveredEntity((prevH) =>
                    prevH?.kind === 'building' && prevH.id === b.id ? null : prevH
                  )
                }
                onPointerDown={(e) => startEntityDrag(e, 'building', b.id, b.x, b.y)}
                onContextMenu={(e) => openContextMenu(e, 'building', b.id)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (activeTool.kind === 'rail') {
                    onClickBuildingForRail(b.id);
                  } else {
                    onSelect({ kind: 'building', id: b.id });
                  }
                }}
                style={{ cursor: activeTool.kind === 'select' ? 'grab' : 'pointer' }}
              >
                {b.buildingId === 'rail-connector-circle' ? (
                  <circle
                    cx={(bounds.x + bounds.width / 2) * TILE_PX}
                    cy={(bounds.y + bounds.height / 2) * TILE_PX}
                    r={(Math.min(bounds.width, bounds.height) * TILE_PX) / 2 - 2}
                    fill={fillColor}
                    fillOpacity={0.85}
                    stroke={
                      isRailSource
                        ? '#38bdf8'
                        : isSelected
                        ? '#ffffff'
                        : isUnshielded
                        ? '#ef4444'
                        : '#0f172a'
                    }
                    strokeWidth={isSelected || isRailSource || isUnshielded ? 2.5 : 1.5}
                  />
                ) : (
                  <rect
                    x={bounds.x * TILE_PX + 2}
                    y={bounds.y * TILE_PX + 2}
                    width={bounds.width * TILE_PX - 4}
                    height={bounds.height * TILE_PX - 4}
                    rx={5}
                    fill={fillColor}
                    fillOpacity={0.85}
                    stroke={
                      isRailSource
                        ? '#38bdf8'
                        : isSelected
                        ? '#ffffff'
                        : isUnshielded
                        ? '#ef4444'
                        : '#0f172a'
                    }
                    strokeWidth={isSelected || isRailSource || isUnshielded ? 2.5 : 1.2}
                  />
                )}
                {(() => {
                  const connectorBadge =
                    b.buildingId === 'rail-connector-circle'
                      ? '1'
                      : b.buildingId === 'rail-connector-4way'
                      ? '4'
                      : b.buildingId === 'rail-modulator'
                      ? b.versionId === 'v2'
                        ? '5'
                        : '3'
                      : null;

                  if (connectorBadge) {
                    return (
                      <text
                        x={(bounds.x + bounds.width / 2) * TILE_PX}
                        y={(bounds.y + bounds.height / 2) * TILE_PX}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#ffffff"
                        fontSize={bounds.width >= 2 ? 15 : 13}
                        fontWeight={800}
                        pointerEvents="none"
                      >
                        {connectorBadge}
                      </text>
                    );
                  }

                  const activeRecipe = b.recipeId
                    ? catalog.recipes.find((r) => r.id === b.recipeId)
                    : null;
                  const craftedItemId = activeRecipe?.outputs[0]?.itemId ?? null;
                  const craftedItem = craftedItemId
                    ? catalog.items.find((i) => i.id === craftedItemId)
                    : null;
                  const showFullGlyph = bounds.width >= 2 && bounds.height >= 2;
                  const cx = (bounds.x + bounds.width / 2) * TILE_PX;
                  const cy = (bounds.y + bounds.height / 2) * TILE_PX;

                  return (
                    <>
                      {showFullGlyph ? (
                        <BuildingIconGlyph
                          buildingId={def.id}
                          category={def.category}
                          x={bounds.x * TILE_PX + 5}
                          y={bounds.y * TILE_PX + 5}
                          size={18}
                        />
                      ) : (
                        <BuildingIconGlyph
                          buildingId={def.id}
                          category={def.category}
                          x={cx - 9}
                          y={cy - 9}
                          size={18}
                        />
                      )}
                      {showFullGlyph && (
                        <>
                          <text
                            x={cx}
                            y={cy - 1}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#ffffff"
                            fontSize={10}
                            fontWeight={700}
                            pointerEvents="none"
                          >
                            {def.name.length > 13 ? `${def.name.slice(0, 12)}…` : def.name}
                          </text>
                          <text
                            x={cx}
                            y={cy + 11}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="rgba(255,255,255,0.85)"
                            fontSize={8.5}
                            pointerEvents="none"
                          >
                            {version.versionId.toUpperCase()}
                            {overlays.showHeatMap ? ` · ${version.heatLoad}H` : ''}
                          </text>
                        </>
                      )}
                      {showFullGlyph && craftedItemId && (
                        <g
                          transform={`translate(${
                            (bounds.x + bounds.width) * TILE_PX - 23
                          }, ${(bounds.y + bounds.height) * TILE_PX - 23})`}
                          pointerEvents="none"
                        >
                          <rect
                            x={0}
                            y={0}
                            width={19}
                            height={19}
                            rx={4}
                            fill="rgba(15, 23, 42, 0.9)"
                            stroke="rgba(34, 211, 238, 0.7)"
                            strokeWidth={1}
                          />
                          <ItemIconGlyph
                            itemId={craftedItemId}
                            category={craftedItem?.category}
                            x={1.5}
                            y={1.5}
                            size={16}
                          />
                        </g>
                      )}
                    </>
                  );
                })()}

                {isUnshielded && (
                  <g
                    transform={`translate(${(bounds.x + bounds.width) * TILE_PX - 6}, ${
                      bounds.y * TILE_PX + 6
                    })`}
                  >
                    <circle r={7} fill="#ef4444" />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#fff"
                      fontSize={10}
                      fontWeight={800}
                    >
                      !
                    </text>
                  </g>
                )}

                {isOverlapping && (
                  <g
                    transform={`translate(${bounds.x * TILE_PX + 8}, ${
                      bounds.y * TILE_PX + 8
                    })`}
                  >
                    <circle r={7} fill="#f59e0b" />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#0f172a"
                      fontSize={9}
                      fontWeight={800}
                    >
                      2×
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Base Core Markers */}
          {design.baseCores.map((core) => {
            const metric = coreMetricMap.get(core.id);
            const style = CORE_STATUS_COLORS[metric?.status ?? 'ok'];
            const isSelected = selection?.kind === 'core' && selection.id === core.id;
            const cx = (core.x + 0.5) * TILE_PX;
            const cy = (core.y + 0.5) * TILE_PX;

            return (
              <g
                key={core.id}
                opacity={
                  dragPreview?.active &&
                  dragPreview.kind === 'core' &&
                  dragPreview.id === core.id
                    ? 0.35
                    : 1
                }
                onPointerEnter={() =>
                  setHoveredEntity({ kind: 'core', id: core.id })
                }
                onPointerLeave={() =>
                  setHoveredEntity((prevH) =>
                    prevH?.kind === 'core' && prevH.id === core.id ? null : prevH
                  )
                }
                onPointerDown={(e) => startEntityDrag(e, 'core', core.id, core.x, core.y)}
                onContextMenu={(e) => openContextMenu(e, 'core', core.id)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect({ kind: 'core', id: core.id });
                }}
                style={{ cursor: activeTool.kind === 'select' ? 'grab' : 'pointer' }}
              >
                <polygon
                  points={`${cx},${cy - 16} ${cx + 16},${cy} ${cx},${cy + 16} ${cx - 16},${cy}`}
                  fill="#0f172a"
                  stroke={isSelected ? '#ffffff' : style.stroke}
                  strokeWidth={isSelected ? 3 : 2.2}
                />
                <BuildingIconGlyph
                  buildingId="base-core"
                  x={cx - 8}
                  y={cy - 12}
                  size={16}
                />
                <text
                  x={cx}
                  y={cy + 8}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={style.stroke}
                  fontSize={8.5}
                  fontWeight={800}
                  pointerEvents="none"
                >
                  L{core.level}
                </text>
                <text
                  x={cx}
                  y={cy + 25}
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize={10}
                  fontWeight={600}
                  pointerEvents="none"
                >
                  {core.label} ({metric ? `${Math.round(metric.utilizationPercent)}%` : '0%'})
                </text>
              </g>
            );
          })}

          {/* Placement Ghost Preview */}
          {ghostPreview && ghostPreview.kind === 'core' && (
            <g pointerEvents="none">
              <circle
                cx={(ghostPreview.x + 0.5) * TILE_PX}
                cy={(ghostPreview.y + 0.5) * TILE_PX}
                r={ghostPreview.radius * TILE_PX}
                fill="rgba(34, 211, 238, 0.1)"
                stroke="#22d3ee"
                strokeDasharray="4 4"
              />
              <circle
                cx={(ghostPreview.x + 0.5) * TILE_PX}
                cy={(ghostPreview.y + 0.5) * TILE_PX}
                r={12}
                fill="rgba(34, 211, 238, 0.4)"
                stroke="#22d3ee"
              />
            </g>
          )}

          {ghostPreview && ghostPreview.kind === 'building' && (
            <rect
              x={ghostPreview.x * TILE_PX + 2}
              y={ghostPreview.y * TILE_PX + 2}
              width={ghostPreview.width * TILE_PX - 4}
              height={ghostPreview.height * TILE_PX - 4}
              rx={5}
              fill={
                ghostPreview.valid
                  ? 'rgba(34, 197, 94, 0.3)'
                  : 'rgba(239, 68, 68, 0.4)'
              }
              stroke={ghostPreview.valid ? '#22c55e' : '#ef4444'}
              strokeWidth={2}
              pointerEvents="none"
            />
          )}

          {/* Live Drag-to-Move Ghost Preview */}
          {dragPreview?.active &&
            dragPreview.kind === 'core' &&
            (() => {
              const core = design.baseCores.find((c) => c.id === dragPreview.id);
              const lvl = core ? coreLevelMap.get(core.level) : null;
              const rPx = (lvl?.radius ?? 24) * TILE_PX;
              const cx = (dragPreview.currentX + 0.5) * TILE_PX;
              const cy = (dragPreview.currentY + 0.5) * TILE_PX;
              return (
                <g pointerEvents="none">
                  <circle
                    cx={cx}
                    cy={cy}
                    r={rPx}
                    fill="rgba(34, 211, 238, 0.12)"
                    stroke="#22d3ee"
                    strokeWidth={1.8}
                    strokeDasharray="5 4"
                  />
                  <polygon
                    points={`${cx},${cy - 16} ${cx + 16},${cy} ${cx},${cy + 16} ${cx - 16},${cy}`}
                    fill="rgba(34, 211, 238, 0.35)"
                    stroke="#22d3ee"
                    strokeWidth={2}
                  />
                </g>
              );
            })()}

          {dragPreview?.active &&
            dragPreview.kind === 'building' &&
            (() => {
              const b = design.buildings.find((item) => item.id === dragPreview.id);
              const def = b ? buildingMap.get(b.buildingId) : null;
              if (!b || !def) return null;
              const fp = getRotatedFootprint(def, b.rotation, b.versionId);
              const valid = !hasBuildingCollision(
                {
                  x: dragPreview.currentX,
                  y: dragPreview.currentY,
                  width: fp.width,
                  height: fp.height,
                },
                b.floor,
                design.buildings,
                buildingMap,
                b.id
              );
              return (
                <rect
                  x={dragPreview.currentX * TILE_PX + 2}
                  y={dragPreview.currentY * TILE_PX + 2}
                  width={fp.width * TILE_PX - 4}
                  height={fp.height * TILE_PX - 4}
                  rx={5}
                  fill={valid ? 'rgba(34, 197, 94, 0.35)' : 'rgba(239, 68, 68, 0.45)'}
                  stroke={valid ? '#22c55e' : '#ef4444'}
                  strokeWidth={2.2}
                  pointerEvents="none"
                />
              );
            })()}
        </g>
      </svg>

      {/* Rich Floating Hover Tooltip (suppressed for currently selected item or open context menu) */}
      {hoveredEntity &&
        pointerPos &&
        !isPanning &&
        !dragPreview?.active &&
        !contextMenu &&
        !(
          selection &&
          selection.kind === hoveredEntity.kind &&
          selection.id === hoveredEntity.id
        ) &&
        (() => {
          const rect = containerRef.current?.getBoundingClientRect();
          const vw = rect ? rect.width : 900;
          const vh = rect ? rect.height : 600;
          const left = Math.min(pointerPos.x + 16, Math.max(12, vw - 260));
          const top = Math.min(pointerPos.y + 16, Math.max(12, vh - 170));

          if (hoveredEntity.kind === 'core') {
            const core = design.baseCores.find((c) => c.id === hoveredEntity.id);
            if (!core) return null;
            const lvl = coreLevelMap.get(core.level);
            const metric = coreMetricMap.get(core.id);
            return (
              <div className="hover-tooltip" style={{ left, top }}>
                <div className="tooltip-header">
                  <span className="tooltip-title-icon">
                    <BuildingIcon buildingId="base-core" size={16} />
                    <strong>{core.label}</strong>
                  </span>
                  <span className="level-pill">Lv.{core.level}</span>
                </div>
                {metric && (
                  <>
                    <div className="tooltip-row">
                      <span>Heat</span>
                      <strong className={`status-text-${metric.status}`}>
                        {metric.currentHeatLoad.toLocaleString()} /{' '}
                        {metric.effectiveMaxHeat.toLocaleString()} (
                        {metric.utilizationPercent.toFixed(1)}%)
                      </strong>
                    </div>
                    <div className="tooltip-row">
                      <span>Status</span>
                      <span className={`status-badge status-${metric.status}`}>
                        {metric.status.toUpperCase()}
                      </span>
                    </div>
                    <div className="tooltip-row">
                      <span>Radius / Buildings</span>
                      <span>
                        r={lvl?.radius ?? 24} · {metric.coveredBuildingIds.length} bldgs
                      </span>
                    </div>
                    {metric.amplifierCoolingBonus > 0 && (
                      <div className="tooltip-row">
                        <span>Amplifiers</span>
                        <span className="cool-text">
                          +{metric.amplifierCoolingBonus} Cooling
                        </span>
                      </div>
                    )}
                    {metric.overlappingBuildingIds.length > 0 && (
                      <div className="tooltip-warn">
                        {metric.overlappingBuildingIds.length} overlapping building(s)
                      </div>
                    )}
                  </>
                )}
                <div className="tooltip-foot">Click to open Inspector · Drag to move</div>
              </div>
            );
          }

          if (hoveredEntity.kind === 'building') {
            const b = design.buildings.find((item) => item.id === hoveredEntity.id);
            const def = b ? buildingMap.get(b.buildingId) : null;
            if (!b || !def) return null;
            const version =
              def.versions.find((v) => v.versionId === b.versionId) ?? def.versions[0];
            const fp = getRotatedFootprint(def, b.rotation, b.versionId);
            const rate = buildingRateMap.get(b.id);
            const isUnshielded = unshieldedSet.has(b.id);
            const isOverlapping = overlappingSet.has(b.id);
            return (
              <div className="hover-tooltip" style={{ left, top }}>
                <div className="tooltip-header">
                  <span className="tooltip-title-icon">
                    <BuildingIcon
                      buildingId={def.id}
                      category={def.category}
                      size={18}
                    />
                    <strong>{def.name}</strong>
                  </span>
                  <span className="level-pill">{version.versionId.toUpperCase()}</span>
                </div>
                <div className="tooltip-row">
                  <span>Size / Pos</span>
                  <span>
                    {fp.width}×{fp.height} · ({b.x}, {b.y}) F{b.floor}
                  </span>
                </div>
                <div className="tooltip-row">
                  <span>{version.coolingBonus ? 'Cooling' : 'Heat'} / Power</span>
                  <span>
                    {version.coolingBonus
                      ? `+${version.coolingBonus} Cool`
                      : `${version.heatLoad} Heat`}{' '}
                    · {version.powerMW >= 0 ? `+${version.powerMW}` : version.powerMW} MW
                  </span>
                </div>
                {b.recipeId && (
                  <div className="tooltip-row">
                    <span>Recipe</span>
                    <span>{recipeNameMap.get(b.recipeId) ?? b.recipeId}</span>
                  </div>
                )}
                {rate && (
                  <div className="tooltip-rates">
                    {rate.inputsPerMin.length > 0 && (
                      <div className="tooltip-rate-line">
                        <span>In:</span>
                        {rate.inputsPerMin.map((i) => {
                          const item = catalog.items.find((it) => it.id === i.itemId);
                          return (
                            <span key={i.itemId} className="inline-item-pill">
                              <ItemIcon
                                itemId={i.itemId}
                                category={item?.category}
                                size={13}
                              />
                              {i.perMinute}/m {item?.name ?? i.itemId}
                            </span>
                          );
                        })}
                      </div>
                    )}
                    <div className="tooltip-rate-line">
                      <span>Out:</span>
                      {rate.outputsPerMin.map((o) => {
                        const item = catalog.items.find((it) => it.id === o.itemId);
                        return (
                          <span key={o.itemId} className="inline-item-pill">
                            <ItemIcon
                              itemId={o.itemId}
                              category={item?.category}
                              size={13}
                            />
                            {o.perMinute}/m {item?.name ?? o.itemId}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
                {isUnshielded && (
                  <div className="tooltip-danger">Unshielded (outside Base Core radii)</div>
                )}
                {isOverlapping && (
                  <div className="tooltip-warn">Inside overlapping Base Cores (2× heat)</div>
                )}
                <div className="tooltip-foot">Click to edit · Drag to move · R rotate</div>
              </div>
            );
          }

          if (hoveredEntity.kind === 'rail') {
            const rail = design.rails.find((r) => r.id === hoveredEntity.id);
            if (!rail) return null;
            const railDef = catalog.rails.find((r) => r.id === rail.railId);
            const metric = railMetricMap.get(rail.id);
            return (
              <div className="hover-tooltip" style={{ left, top }}>
                <div className="tooltip-header">
                  <strong>{railDef?.label ?? rail.railId}</strong>
                  {metric && (
                    <span className={`status-badge status-${metric.status}`}>
                      {metric.status.toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="tooltip-row">
                  <span>Item</span>
                  <span className="inline-item-pill">
                    {rail.itemId ? (
                      <>
                        <ItemIcon
                          itemId={rail.itemId}
                          category={
                            catalog.items.find((it) => it.id === rail.itemId)?.category
                          }
                          size={14}
                        />
                        {itemNameMap.get(rail.itemId) ?? rail.itemId}
                      </>
                    ) : (
                      'Auto'
                    )}
                  </span>
                </div>
                {metric && (
                  <div className="tooltip-row">
                    <span>Throughput</span>
                    <strong>
                      {metric.requiredItemsPerMin} / {metric.maxCapacityPerMin} /min (
                      {metric.utilizationPercent.toFixed(0)}%)
                    </strong>
                  </div>
                )}
                <div className="tooltip-foot">Click to upgrade or edit rail</div>
              </div>
            );
          }

          return null;
        })()}

      {/* Right-Click Context Menu */}
      {contextMenu &&
        (() => {
          const rect = containerRef.current?.getBoundingClientRect();
          const vw = rect ? rect.width : 900;
          const vh = rect ? rect.height : 600;
          const left = Math.min(contextMenu.x, Math.max(8, vw - 210));
          const top = Math.min(contextMenu.y, Math.max(8, vh - 240));
          const close = () => setContextMenu(null);

          if (contextMenu.kind === 'core') {
            const core = design.baseCores.find((c) => c.id === contextMenu.id);
            if (!core) return null;
            const maxLvl = Math.max(...catalog.baseCoreLevels.map((l) => l.level));
            return (
              <div
                className="context-menu"
                style={{ left, top }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="context-menu-title context-menu-title-icon">
                  <BuildingIcon buildingId="base-core" size={15} />
                  <span>
                    {core.label} (Lv.{core.level})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelect({ kind: 'core', id: core.id });
                    close();
                  }}
                >
                  Inspect / Edit
                </button>
                {core.level < maxLvl && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateCoreLevel(core.id, core.level + 1);
                      close();
                    }}
                  >
                    Upgrade to Lv.{core.level + 1}
                  </button>
                )}
                {core.level > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateCoreLevel(core.id, core.level - 1);
                      close();
                    }}
                  >
                    Downgrade to Lv.{core.level - 1}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onPickTool({ kind: 'core', id: core.id });
                    close();
                  }}
                >
                  Pick Core Tool (Q)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    centerOnGridPoint(core.x + 0.5, core.y + 0.5, Math.max(zoom, 0.85));
                    close();
                  }}
                >
                  Recenter Here
                </button>
                <div className="context-menu-sep" />
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    onDeleteEntity({ kind: 'core', id: core.id });
                    close();
                  }}
                >
                  Delete Core (Del)
                </button>
              </div>
            );
          }

          if (contextMenu.kind === 'building') {
            const b = design.buildings.find((item) => item.id === contextMenu.id);
            const def = b ? buildingMap.get(b.buildingId) : null;
            if (!b || !def) return null;
            const verIdx = def.versions.findIndex((v) => v.versionId === b.versionId);
            const nextVer = verIdx >= 0 ? def.versions[verIdx + 1] : undefined;
            const prevVer = verIdx > 0 ? def.versions[verIdx - 1] : undefined;
            const center = getBuildingCenter(b, def);

            return (
              <div
                className="context-menu"
                style={{ left, top }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="context-menu-title context-menu-title-icon">
                  <BuildingIcon
                    buildingId={def.id}
                    category={def.category}
                    size={16}
                  />
                  <span>
                    {def.name} ({b.versionId.toUpperCase()})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelect({ kind: 'building', id: b.id });
                    close();
                  }}
                >
                  Inspect / Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRotateBuilding(b.id);
                    close();
                  }}
                >
                  Rotate 90° (R)
                </button>
                {nextVer && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateBuildingVersion(b.id, nextVer.versionId);
                      close();
                    }}
                  >
                    Upgrade to {nextVer.versionId.toUpperCase()}
                  </button>
                )}
                {prevVer && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateBuildingVersion(b.id, prevVer.versionId);
                      close();
                    }}
                  >
                    Downgrade to {prevVer.versionId.toUpperCase()}
                  </button>
                )}
                {(() => {
                  const compatibleRecipes = catalog.recipes.filter((r) =>
                    r.buildingIds.includes(def.id)
                  );
                  if (compatibleRecipes.length === 0) return null;
                  return (
                    <>
                      <div className="context-menu-sep" />
                      <div className="context-menu-subtitle">Craft Item</div>
                      <button
                        type="button"
                        className={!b.recipeId ? 'active-ctx' : ''}
                        onClick={() => {
                          onUpdateBuildingRecipe(b.id, null);
                          close();
                        }}
                      >
                        <span>— Idle (No Item)</span>
                      </button>
                      {compatibleRecipes.map((r) => {
                        const out = r.outputs[0];
                        const item = out
                          ? catalog.items.find((i) => i.id === out.itemId)
                          : null;
                        const active = b.recipeId === r.id;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            className={`ctx-craft-btn ${active ? 'active-ctx' : ''}`}
                            onClick={() => {
                              onUpdateBuildingRecipe(b.id, r.id);
                              close();
                            }}
                          >
                            {out && (
                              <ItemIcon
                                itemId={out.itemId}
                                category={item?.category}
                                size={15}
                              />
                            )}
                            <span>{item?.name ?? r.name}</span>
                            {active && <span className="ctx-check">✓</span>}
                          </button>
                        );
                      })}
                    </>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => {
                    onPickTool({ kind: 'building', id: b.id });
                    close();
                  }}
                >
                  Duplicate / Pick Tool (Q)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    centerOnGridPoint(center.x, center.y, Math.max(zoom, 1.0));
                    close();
                  }}
                >
                  Recenter Here
                </button>
                <div className="context-menu-sep" />
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    onDeleteEntity({ kind: 'building', id: b.id });
                    close();
                  }}
                >
                  Delete Building (Del)
                </button>
              </div>
            );
          }

          if (contextMenu.kind === 'rail') {
            const r = design.rails.find((item) => item.id === contextMenu.id);
            if (!r) return null;
            const railIdx = catalog.rails.findIndex((item) => item.id === r.railId);
            const nextRail = railIdx >= 0 ? catalog.rails[railIdx + 1] : undefined;
            const railDef = catalog.rails[railIdx];
            return (
              <div
                className="context-menu"
                style={{ left, top }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="context-menu-title">
                  {railDef?.label ?? r.railId}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelect({ kind: 'rail', id: r.id });
                    close();
                  }}
                >
                  Inspect / Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onReverseRail(r.id);
                    close();
                  }}
                >
                  Reverse Direction (R)
                </button>
                {nextRail && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpgradeRail(r.id, nextRail.id);
                      close();
                    }}
                  >
                    Upgrade to {nextRail.label}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onPickTool({ kind: 'rail', id: r.id });
                    close();
                  }}
                >
                  Pick Rail Tool (Q)
                </button>
                <div className="context-menu-sep" />
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    onDeleteEntity({ kind: 'rail', id: r.id });
                    close();
                  }}
                >
                  Delete Rail (Del)
                </button>
              </div>
            );
          }

          return null;
        })()}
    </div>
  );
};
