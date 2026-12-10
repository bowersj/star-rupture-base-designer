export type Rotation = 0 | 90 | 180 | 270;

export interface PlacedBaseCore {
  id: string;
  label: string;
  level: number;
  x: number;
  y: number;
  floor: number;
}

export interface PlacedBuilding {
  id: string;
  buildingId: string;
  versionId: string;
  x: number;
  y: number;
  floor: number;
  rotation: Rotation;
  recipeId?: string | null;
}

export interface GridPoint {
  x: number;
  y: number;
}

export interface PlacedRail {
  id: string;
  railId: string;
  fromBuildingId: string;
  toBuildingId: string;
  itemId?: string | null;
  flowOverridePerMin?: number | null;
  floor: number;
  waypoints?: GridPoint[];
}

export interface BaseDesignDocument {
  schemaVersion: number;
  name: string;
  gridSize: {
    width: number;
    height: number;
  };
  activeFloor?: number;
  baseCores: PlacedBaseCore[];
  buildings: PlacedBuilding[];
  rails: PlacedRail[];
}
