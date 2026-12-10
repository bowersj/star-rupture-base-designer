import type { GameCatalog } from '../types/catalog';
import type { BaseDesignDocument } from '../types/design';

const DESIGN_STORAGE_KEY = 'star-rupture-base-designer:design:v1';
const CATALOG_STORAGE_KEY = 'star-rupture-base-designer:catalog:v1';

export interface ValidationResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export function validateDesignDocument(
  raw: unknown
): ValidationResult<BaseDesignDocument> {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Design JSON must be an object.' };
  }
  const obj = raw as Record<string, unknown>;

  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) {
    return { ok: false, error: 'Missing or invalid schemaVersion (>= 1).' };
  }
  if (typeof obj.name !== 'string' || obj.name.trim().length === 0) {
    return { ok: false, error: 'Missing or empty design name.' };
  }
  if (
    !obj.gridSize ||
    typeof obj.gridSize !== 'object' ||
    typeof (obj.gridSize as Record<string, unknown>).width !== 'number' ||
    typeof (obj.gridSize as Record<string, unknown>).height !== 'number' ||
    ((obj.gridSize as Record<string, unknown>).width as number) < 10 ||
    ((obj.gridSize as Record<string, unknown>).height as number) < 10
  ) {
    return { ok: false, error: 'gridSize.width and gridSize.height must be >= 10.' };
  }
  if (!Array.isArray(obj.baseCores) || !Array.isArray(obj.buildings) || !Array.isArray(obj.rails)) {
    return { ok: false, error: 'baseCores, buildings, and rails must be arrays.' };
  }

  for (const core of obj.baseCores as Array<Record<string, unknown>>) {
    if (
      typeof core.id !== 'string' ||
      typeof core.label !== 'string' ||
      typeof core.level !== 'number' ||
      core.level < 1 ||
      typeof core.x !== 'number' ||
      typeof core.y !== 'number' ||
      typeof core.floor !== 'number' ||
      core.floor < 0
    ) {
      return { ok: false, error: 'Invalid Base Core entry in baseCores[].' };
    }
  }

  const validRotations = new Set([0, 90, 180, 270]);
  for (const b of obj.buildings as Array<Record<string, unknown>>) {
    if (
      typeof b.id !== 'string' ||
      typeof b.buildingId !== 'string' ||
      typeof b.versionId !== 'string' ||
      typeof b.x !== 'number' ||
      typeof b.y !== 'number' ||
      typeof b.floor !== 'number' ||
      b.floor < 0 ||
      !validRotations.has(b.rotation as number)
    ) {
      return { ok: false, error: 'Invalid building entry in buildings[].' };
    }
  }

  for (const r of obj.rails as Array<Record<string, unknown>>) {
    if (
      typeof r.id !== 'string' ||
      typeof r.railId !== 'string' ||
      typeof r.fromBuildingId !== 'string' ||
      typeof r.toBuildingId !== 'string' ||
      typeof r.floor !== 'number' ||
      r.floor < 0
    ) {
      return { ok: false, error: 'Invalid rail entry in rails[].' };
    }
  }

  return { ok: true, data: obj as unknown as BaseDesignDocument };
}

export function validateGameCatalog(raw: unknown): ValidationResult<GameCatalog> {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Catalog JSON must be an object.' };
  }
  const obj = raw as Record<string, unknown>;

  if (typeof obj.catalogVersion !== 'string' || !obj.catalogVersion) {
    return { ok: false, error: 'Missing catalogVersion.' };
  }
  if (typeof obj.gameVersion !== 'string' || !obj.gameVersion) {
    return { ok: false, error: 'Missing gameVersion.' };
  }
  if (!Array.isArray(obj.baseCoreLevels) || obj.baseCoreLevels.length === 0) {
    return { ok: false, error: 'baseCoreLevels must be a non-empty array.' };
  }
  if (!Array.isArray(obj.buildings) || obj.buildings.length === 0) {
    return { ok: false, error: 'buildings must be a non-empty array.' };
  }
  if (!Array.isArray(obj.rails) || obj.rails.length === 0) {
    return { ok: false, error: 'rails must be a non-empty array.' };
  }
  if (!Array.isArray(obj.items) || obj.items.length === 0) {
    return { ok: false, error: 'items must be a non-empty array.' };
  }
  if (!Array.isArray(obj.recipes)) {
    return { ok: false, error: 'recipes must be an array.' };
  }

  for (const r of obj.rails as Array<Record<string, unknown>>) {
    if (
      typeof r.speedPerMinute !== 'number' ||
      r.speedPerMinute <= 0 ||
      typeof r.lanes !== 'number' ||
      r.lanes < 1
    ) {
      return { ok: false, error: 'Every rail must have speedPerMinute > 0 and lanes >= 1.' };
    }
  }

  return { ok: true, data: obj as unknown as GameCatalog };
}

export function saveDesignToLocalStorage(design: BaseDesignDocument): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(DESIGN_STORAGE_KEY, JSON.stringify(design));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadDesignFromLocalStorage(): BaseDesignDocument | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(DESIGN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const result = validateDesignDocument(parsed);
    return result.ok && result.data ? result.data : null;
  } catch {
    return null;
  }
}

export function saveCustomCatalogToLocalStorage(catalog: GameCatalog | null): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (catalog === null) {
      localStorage.removeItem(CATALOG_STORAGE_KEY);
    } else {
      localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(catalog));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCustomCatalogFromLocalStorage(): GameCatalog | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const result = validateGameCatalog(parsed);
    return result.ok && result.data ? result.data : null;
  } catch {
    return null;
  }
}
