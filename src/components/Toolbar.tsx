import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Database,
  Download,
  Eye,
  FileJson,
  FilePlus,
  Flame,
  FolderOpen,
  GitBranch,
  Keyboard,
  Layers,
  LayoutGrid,
  Network,
  RotateCcw,
  Settings,
  Sparkles,
  Upload,
  Workflow,
} from 'lucide-react';

export type AppView = 'map' | 'planner' | 'graph';

export interface OverlayOptions {
  showCoreRadii: boolean;
  showHeatMap: boolean;
  showRailSpeeds: boolean;
}

export interface ToolbarViewOption {
  id: AppView;
  label: string;
  shortcutHint: string;
}

export const TOOLBAR_VIEWS: readonly ToolbarViewOption[] = [
  { id: 'map', label: 'Base Designer', shortcutHint: '2D Base Designer' },
  { id: 'planner', label: 'Flow Planner', shortcutHint: 'Production Flow Planner (P)' },
  { id: 'graph', label: 'Item Graph', shortcutHint: 'Item Dependency Graph (I)' },
] as const;

export interface ToolbarLayoutState {
  activeView: AppView;
  availableViews: readonly ToolbarViewOption[];
  showBaseName: boolean;
  showFloors: boolean;
  showMapOverlays: boolean;
  showBaseFileMenu: boolean;
  showCatalogMenu: boolean;
  showShortcutsButton: boolean;
}

/**
 * Pure helper describing which toolbar sections are visible for each workspace view.
 */
export function getToolbarLayoutForView(activeView: AppView): ToolbarLayoutState {
  const isMap = activeView === 'map';
  return {
    activeView,
    availableViews: TOOLBAR_VIEWS,
    showBaseName: isMap,
    showFloors: isMap,
    showMapOverlays: isMap,
    showBaseFileMenu: isMap,
    showCatalogMenu: true,
    showShortcutsButton: true,
  };
}

interface ToolbarProps {
  activeView: AppView;
  baseName: string;
  activeFloor: number;
  overlays: OverlayOptions;
  isCustomCatalog: boolean;
  onChangeView: (view: AppView) => void;
  onBaseNameChange: (name: string) => void;
  onFloorChange: (floor: number) => void;
  onToggleOverlay: (key: keyof OverlayOptions) => void;
  onLoadSample: () => void;
  onClearBase: () => void;
  onExportDesign: () => void;
  onImportDesign: (file: File) => void;
  onExportCatalog: () => void;
  onImportCatalog: (file: File) => void;
  onResetCatalog: () => void;
  onToggleShortcuts: () => void;
}

type OpenMenu = 'base' | 'catalog' | null;

export const Toolbar: React.FC<ToolbarProps> = ({
  activeView,
  baseName,
  activeFloor,
  overlays,
  isCustomCatalog,
  onChangeView,
  onBaseNameChange,
  onFloorChange,
  onToggleOverlay,
  onLoadSample,
  onClearBase,
  onExportDesign,
  onImportDesign,
  onExportCatalog,
  onImportCatalog,
  onResetCatalog,
  onToggleShortcuts,
}) => {
  const designFileRef = useRef<HTMLInputElement>(null);
  const catalogFileRef = useRef<HTMLInputElement>(null);
  const menusContainerRef = useRef<HTMLDivElement>(null);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);

  const layout = getToolbarLayoutForView(activeView);

  // Close dropdown menus when switching views
  useEffect(() => {
    setOpenMenu(null);
  }, [activeView]);

  // Close dropdown menus on outside click or Escape
  useEffect(() => {
    if (!openMenu) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (
        menusContainerRef.current &&
        !menusContainerRef.current.contains(e.target as Node)
      ) {
        setOpenMenu(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpenMenu(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [openMenu]);

  const renderViewIcon = (id: AppView) => {
    switch (id) {
      case 'map':
        return <LayoutGrid size={14} />;
      case 'planner':
        return <Workflow size={14} />;
      case 'graph':
        return <Network size={14} />;
    }
  };

  return (
    <header className="toolbar">
      {/* Left Zone: Brand + Primary Workspace Navigation */}
      <div className="toolbar-left">
        <button
          type="button"
          className="toolbar-brand"
          onClick={() => onChangeView('map')}
          title="StarRupture Base Designer"
        >
          <Flame size={17} className="brand-icon" />
          <span className="brand-title">StarRupture</span>
        </button>

        <nav
          className="view-switcher"
          role="tablist"
          aria-label="Workspace Views"
        >
          {layout.availableViews.map((view) => {
            const isActive = activeView === view.id;
            return (
              <button
                key={view.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`view-tab ${isActive ? 'active' : ''}`}
                onClick={() => onChangeView(view.id)}
                title={view.shortcutHint}
              >
                {renderViewIcon(view.id)}
                <span>{view.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Center Zone: Dynamic Context Controls (Base Designer only) */}
      {(layout.showBaseName || layout.showFloors || layout.showMapOverlays) && (
        <div className="toolbar-center">
          {layout.showBaseName && (
            <input
              className="base-name-input"
              value={baseName}
              onChange={(e) => onBaseNameChange(e.target.value)}
              aria-label="Base Name"
              placeholder="Base name..."
            />
          )}

          {layout.showFloors && (
            <>
              <span className="toolbar-divider" aria-hidden="true" />
              <div className="toolbar-segment" role="group" aria-label="Floor selector">
                <span className="segment-icon" title="Active Floor (Keys 1–4)">
                  <Layers size={13} />
                </span>
                {[0, 1, 2, 3].map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`segment-btn ${activeFloor === f ? 'active' : ''}`}
                    onClick={() => onFloorChange(f)}
                    title={`Switch to Floor ${f} (Key ${f + 1})`}
                  >
                    F{f}
                  </button>
                ))}
              </div>
            </>
          )}

          {layout.showMapOverlays && (
            <>
              <span className="toolbar-divider" aria-hidden="true" />
              <div className="toolbar-group" role="group" aria-label="Map overlays">
                <button
                  type="button"
                  className={`btn-chip ${overlays.showCoreRadii ? 'active' : ''}`}
                  onClick={() => onToggleOverlay('showCoreRadii')}
                  title="Toggle Base Core Radius Rings (G)"
                >
                  <Eye size={13} /> Radii
                </button>
                <button
                  type="button"
                  className={`btn-chip ${overlays.showHeatMap ? 'active' : ''}`}
                  onClick={() => onToggleOverlay('showHeatMap')}
                  title="Toggle Thermal Heat Highlights (H)"
                >
                  <Flame size={13} /> Heat
                </button>
                <button
                  type="button"
                  className={`btn-chip ${overlays.showRailSpeeds ? 'active' : ''}`}
                  onClick={() => onToggleOverlay('showRailSpeeds')}
                  title="Toggle Rail Speed Badges"
                >
                  <GitBranch size={13} /> Rails
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Right Zone: Contextual File Menu + Tucked-Away Configuration & Help */}
      <div className="toolbar-right" ref={menusContainerRef}>
        {layout.showBaseFileMenu && (
          <div className="toolbar-dropdown">
            <button
              type="button"
              className={`btn-action ${openMenu === 'base' ? 'active' : ''}`}
              aria-haspopup="menu"
              aria-expanded={openMenu === 'base'}
              onClick={() => setOpenMenu((m) => (m === 'base' ? null : 'base'))}
              title="Base design file actions"
            >
              <FileJson size={13} />
              <span>Base</span>
              <ChevronDown size={12} className="menu-chevron" />
            </button>

            {openMenu === 'base' && (
              <div className="toolbar-menu" role="menu" aria-label="Base file actions">
                <button
                  type="button"
                  role="menuitem"
                  className="toolbar-menu-item"
                  onClick={() => {
                    setOpenMenu(null);
                    onClearBase();
                  }}
                >
                  <FilePlus size={14} />
                  <span>New Blank Base</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="toolbar-menu-item"
                  onClick={() => {
                    setOpenMenu(null);
                    onLoadSample();
                  }}
                >
                  <Sparkles size={14} />
                  <span>Load Sample Base</span>
                </button>
                <div className="toolbar-menu-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="toolbar-menu-item"
                  onClick={() => {
                    setOpenMenu(null);
                    onExportDesign();
                  }}
                >
                  <Download size={14} />
                  <span>Save Base JSON</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="toolbar-menu-item"
                  onClick={() => {
                    setOpenMenu(null);
                    designFileRef.current?.click();
                  }}
                >
                  <FolderOpen size={14} />
                  <span>Load Base JSON...</span>
                </button>
              </div>
            )}
          </div>
        )}

        {layout.showCatalogMenu && (
          <div className="toolbar-dropdown">
            <button
              type="button"
              className={`btn-icon ${openMenu === 'catalog' ? 'active' : ''} ${
                isCustomCatalog ? 'has-indicator' : ''
              }`}
              aria-haspopup="menu"
              aria-expanded={openMenu === 'catalog'}
              aria-label="Game Data & Configuration"
              onClick={() => setOpenMenu((m) => (m === 'catalog' ? null : 'catalog'))}
              title={
                isCustomCatalog
                  ? 'Game Data & Configuration (Custom Patch Active)'
                  : 'Game Data & Configuration'
              }
            >
              <Settings size={14} />
              {isCustomCatalog && <span className="status-dot" aria-hidden="true" />}
            </button>

            {openMenu === 'catalog' && (
              <div
                className="toolbar-menu"
                role="menu"
                aria-label="Game Data & Configuration"
              >
                <div className="toolbar-menu-header">
                  <Database size={12} />
                  <span>Game Data Catalog</span>
                  <span
                    className={`catalog-badge ${
                      isCustomCatalog ? 'custom' : 'default'
                    }`}
                  >
                    {isCustomCatalog ? 'Custom' : 'Bundled'}
                  </span>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  className="toolbar-menu-item"
                  onClick={() => {
                    setOpenMenu(null);
                    onExportCatalog();
                  }}
                >
                  <Download size={14} />
                  <span>Export Catalog JSON</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="toolbar-menu-item"
                  onClick={() => {
                    setOpenMenu(null);
                    catalogFileRef.current?.click();
                  }}
                >
                  <Upload size={14} />
                  <span>Import Custom Patch...</span>
                </button>
                {isCustomCatalog && (
                  <>
                    <div className="toolbar-menu-divider" />
                    <button
                      type="button"
                      role="menuitem"
                      className="toolbar-menu-item warn"
                      onClick={() => {
                        setOpenMenu(null);
                        onResetCatalog();
                      }}
                    >
                      <RotateCcw size={14} />
                      <span>Reset to Default Catalog</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {layout.showShortcutsButton && (
          <button
            type="button"
            className="btn-icon"
            onClick={onToggleShortcuts}
            aria-label="Keyboard Shortcuts"
            title="Keyboard Shortcuts (?)"
          >
            <Keyboard size={14} />
          </button>
        )}

        {/* Hidden file inputs */}
        <input
          ref={designFileRef}
          type="file"
          accept=".json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportDesign(f);
            e.target.value = '';
          }}
        />
        <input
          ref={catalogFileRef}
          type="file"
          accept=".json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportCatalog(f);
            e.target.value = '';
          }}
        />
      </div>
    </header>
  );
};
