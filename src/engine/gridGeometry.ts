import type { BuildingDefinition } from '../types/catalog';
import type { PlacedBuilding, Rotation } from '../types/design';

export interface RectBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getVersionFootprint(
  building: BuildingDefinition,
  versionId?: string
): { width: number; height: number } {
  if (versionId) {
    const version = building.versions.find((v) => v.versionId === versionId);
    if (version?.footprint) {
      return version.footprint;
    }
  }
  return building.footprint;
}

export function getRotatedFootprint(
  building: BuildingDefinition,
  rotation: Rotation,
  versionId?: string
): { width: number; height: number } {
  const base = getVersionFootprint(building, versionId);
  if (rotation === 90 || rotation === 270) {
    return {
      width: base.height,
      height: base.width,
    };
  }
  return {
    width: base.width,
    height: base.height,
  };
}

export function getBuildingBounds(
  placed: PlacedBuilding,
  def: BuildingDefinition
): RectBounds {
  const fp = getRotatedFootprint(def, placed.rotation, placed.versionId);
  return {
    x: placed.x,
    y: placed.y,
    width: fp.width,
    height: fp.height,
  };
}

export function getBuildingCenter(
  placed: PlacedBuilding,
  def: BuildingDefinition
): { x: number; y: number } {
  const bounds = getBuildingBounds(placed, def);
  return {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  };
}

export function rectsOverlap(a: RectBounds, b: RectBounds): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function hasBuildingCollision(
  candidate: RectBounds,
  floor: number,
  existingBuildings: PlacedBuilding[],
  buildingMap: Map<string, BuildingDefinition>,
  ignoreBuildingId?: string
): boolean {
  for (const other of existingBuildings) {
    if (other.floor !== floor) continue;
    if (ignoreBuildingId && other.id === ignoreBuildingId) continue;
    const otherDef = buildingMap.get(other.buildingId);
    if (!otherDef) continue;
    const otherBounds = getBuildingBounds(other, otherDef);
    if (rectsOverlap(candidate, otherBounds)) {
      return true;
    }
  }
  return false;
}

export function euclideanDistance(
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function getPerimeterAnchor(
  bounds: RectBounds,
  target: { x: number; y: number },
  isCircle = false
): { x: number; y: number } {
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const dx = target.x - cx;
  const dy = target.y - cy;

  if (dx === 0 && dy === 0) {
    return { x: cx, y: cy };
  }

  if (isCircle) {
    const r = Math.min(bounds.width, bounds.height) / 2;
    const dist = Math.hypot(dx, dy);
    const t = Math.min(r / dist, 1);
    return { x: cx + dx * t, y: cy + dy * t };
  }

  const halfW = bounds.width / 2;
  const halfH = bounds.height / 2;
  const tx = dx !== 0 ? halfW / Math.abs(dx) : Infinity;
  const ty = dy !== 0 ? halfH / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty, 1);
  return { x: cx + dx * t, y: cy + dy * t };
}
