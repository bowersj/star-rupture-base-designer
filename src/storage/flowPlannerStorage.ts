import type { GameCatalog } from '../types/catalog';
import {
  getDefaultTargetRate,
  type FlowItemOverride,
  type FlowPlanDocument,
  type FlowTarget,
  type FlowTierPreset,
} from '../engine/flowPlannerEngine';
import type { ValidationResult } from './designStorage';

const FLOW_PLANNER_STORAGE_KEY = 'star-rupture-base-designer:flow-planner:v1';

export interface FlowPlannerWorkspaceState {
  schemaVersion: number;
  activeTabId: string;
  tabs: FlowPlanDocument[];
}

function makePlanId(): string {
  return `plan-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function createStarterFlowPlan(
  catalog: GameCatalog,
  name = 'Production Plan 1'
): FlowPlanDocument {
  const preferred =
    catalog.items.find((i) => i.id === 'reinforced-housing') ??
    catalog.items.find((i) => i.id === 'turbines') ??
    catalog.items.find((i) => i.category === 'advanced') ??
    catalog.items[0];

  const targets: FlowTarget[] = preferred
    ? [
        {
          itemId: preferred.id,
          targetPerMin: getDefaultTargetRate(catalog, preferred.id),
        },
      ]
    : [];

  return {
    schemaVersion: 1,
    id: makePlanId(),
    name,
    targets,
    tierPreset: 'standard',
    overrides: {},
  };
}

export function createEmptyFlowPlan(name: string): FlowPlanDocument {
  return {
    schemaVersion: 1,
    id: makePlanId(),
    name,
    targets: [],
    tierPreset: 'standard',
    overrides: {},
  };
}

export function createDefaultFlowPlannerWorkspace(
  catalog: GameCatalog
): FlowPlannerWorkspaceState {
  const starter = createStarterFlowPlan(catalog, 'Plan 1');
  return {
    schemaVersion: 1,
    activeTabId: starter.id,
    tabs: [starter],
  };
}

export function validateFlowPlanDocument(
  raw: unknown
): ValidationResult<FlowPlanDocument> {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Flow plan JSON must be an object.' };
  }
  const obj = raw as Record<string, unknown>;

  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) {
    return { ok: false, error: 'Missing or invalid schemaVersion (>= 1).' };
  }
  if (typeof obj.name !== 'string' || obj.name.trim().length === 0) {
    return { ok: false, error: 'Missing or empty plan name.' };
  }
  if (!Array.isArray(obj.targets)) {
    return { ok: false, error: 'targets must be an array.' };
  }

  const targetMap = new Map<string, number>();
  for (const entry of obj.targets as Array<Record<string, unknown>>) {
    if (
      !entry ||
      typeof entry !== 'object' ||
      typeof entry.itemId !== 'string' ||
      entry.itemId.trim().length === 0 ||
      typeof entry.targetPerMin !== 'number' ||
      !Number.isFinite(entry.targetPerMin) ||
      entry.targetPerMin <= 0
    ) {
      return {
        ok: false,
        error: 'Each target must have a non-empty itemId and targetPerMin > 0.',
      };
    }
    targetMap.set(
      entry.itemId,
      (targetMap.get(entry.itemId) ?? 0) + entry.targetPerMin
    );
  }
  const validTargets: FlowTarget[] = Array.from(targetMap.entries()).map(
    ([itemId, targetPerMin]) => ({ itemId, targetPerMin })
  );

  const tierPreset: FlowTierPreset =
    obj.tierPreset === 'upgraded' ? 'upgraded' : 'standard';

  const overrides: Record<string, FlowItemOverride> = {};
  if (obj.overrides !== undefined) {
    if (!obj.overrides || typeof obj.overrides !== 'object' || Array.isArray(obj.overrides)) {
      return { ok: false, error: 'overrides must be a key-value object.' };
    }
    for (const [k, v] of Object.entries(obj.overrides as Record<string, unknown>)) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) {
        return { ok: false, error: `Invalid override entry for "${k}".` };
      }
      const ov = v as Record<string, unknown>;
      const clean: FlowItemOverride = {};
      if (typeof ov.recipeId === 'string' && ov.recipeId) clean.recipeId = ov.recipeId;
      if (typeof ov.buildingId === 'string' && ov.buildingId) clean.buildingId = ov.buildingId;
      if (typeof ov.versionId === 'string' && ov.versionId) clean.versionId = ov.versionId;
      overrides[k] = clean;
    }
  }

  return {
    ok: true,
    data: {
      schemaVersion: obj.schemaVersion,
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : makePlanId(),
      name: obj.name.trim(),
      targets: validTargets,
      tierPreset,
      overrides,
    },
  };
}

export function saveFlowPlannerToLocalStorage(
  state: FlowPlannerWorkspaceState
): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(FLOW_PLANNER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadFlowPlannerFromLocalStorage(): FlowPlannerWorkspaceState | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(FLOW_PLANNER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.tabs) ||
      parsed.tabs.length === 0
    ) {
      return null;
    }
    const validTabs: FlowPlanDocument[] = [];
    for (const tabRaw of parsed.tabs) {
      const res = validateFlowPlanDocument(tabRaw);
      if (res.ok && res.data) {
        validTabs.push(res.data);
      }
    }
    if (validTabs.length === 0) return null;

    const activeTabId =
      typeof parsed.activeTabId === 'string' &&
      validTabs.some((t) => t.id === parsed.activeTabId)
        ? parsed.activeTabId
        : validTabs[0].id;

    return {
      schemaVersion: 1,
      activeTabId,
      tabs: validTabs,
    };
  } catch {
    return null;
  }
}
