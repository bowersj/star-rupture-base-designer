export type BuildingCategory =
  | 'extraction'
  | 'refining'
  | 'manufacturing'
  | 'power'
  | 'storage'
  | 'logistics'
  | 'thermal'
  | 'defense'
  | 'structural';

export type ItemCategory =
  | 'raw'
  | 'refined'
  | 'component'
  | 'advanced'
  | 'fluid'
  | 'consumable'
  | 'equipment';

export interface ItemAmount {
  itemId: string;
  amount: number;
}

export interface BaseCoreLevel {
  level: number;
  label: string;
  coolingCapacity: number;
  radius: number;
  upgradeCost?: ItemAmount[];
}

export interface BuildingVersion {
  versionId: string;
  label: string;
  heatLoad: number;
  coolingBonus?: number;
  tempReduction?: number;
  powerMW: number;
  speedMultiplier: number;
  inputPorts?: number;
  outputPorts?: number;
  footprint?: {
    width: number;
    height: number;
  };
}

export interface BuildingDefinition {
  id: string;
  name: string;
  category: BuildingCategory;
  color?: string;
  footprint: {
    width: number;
    height: number;
  };
  versions: BuildingVersion[];
}

export interface RailDefinition {
  id: string;
  label: string;
  version: string;
  speedPerMinute: number;
  lanes: number;
  isMultiRail: boolean;
  color?: string;
}

export interface ItemDefinition {
  id: string;
  name: string;
  category: ItemCategory;
}

export interface RecipeRate {
  itemId: string;
  perMinute: number;
}

export interface RecipeDefinition {
  id: string;
  name: string;
  buildingIds: string[];
  inputs: RecipeRate[];
  outputs: RecipeRate[];
}

export interface GameCatalog {
  catalogVersion: string;
  gameVersion: string;
  baseCoreLevels: BaseCoreLevel[];
  buildings: BuildingDefinition[];
  rails: RailDefinition[];
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
}
