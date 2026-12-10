import React, { useRef } from 'react';
import {
  Download,
  Eye,
  FilePlus,
  Flame,
  FolderOpen,
  GitBranch,
  Keyboard,
  Layers,
  Network,
  RotateCcw,
  Sparkles,
  Upload,
  Workflow,
} from 'lucide-react';

export interface OverlayOptions {
  showCoreRadii: boolean;
  showHeatMap: boolean;
  showRailSpeeds: boolean;
}

interface ToolbarProps {
  baseName: string;
  activeFloor: number;
  overlays: OverlayOptions;
  isCustomCatalog: boolean;
  showDependencyGraph: boolean;
  showFlowPlanner: boolean;
  onBaseNameChange: (name: string) => void;
  onFloorChange: (floor: number) => void;
  onToggleOverlay: (key: keyof OverlayOptions) => void;
  onToggleDependencyGraph: () => void;
  onToggleFlowPlanner: () => void;
  onLoadSample: () => void;
  onClearBase: () => void;
  onExportDesign: () => void;
  onImportDesign: (file: File) => void;
  onExportCatalog: () => void;
  onImportCatalog: (file: File) => void;
  onResetCatalog: () => void;
  onToggleShortcuts: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  baseName,
  activeFloor,
  overlays,
  isCustomCatalog,
  showDependencyGraph,
  showFlowPlanner,
  onBaseNameChange,
  onFloorChange,
  onToggleOverlay,
  onToggleDependencyGraph,
  onToggleFlowPlanner,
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

  return (
    <header className="toolbar">
      <div className="toolbar-brand">
        <Flame size={18} className="brand-icon" />
        <span className="brand-title">StarRupture Base Designer</span>
        <input
          className="base-name-input"
          value={baseName}
          onChange={(e) => onBaseNameChange(e.target.value)}
          aria-label="Base Name"
        />
      </div>

      <div className="toolbar-group">
        <span className="group-label">
          <Layers size={14} /> Floor
        </span>
        {[0, 1, 2, 3].map((f) => (
          <button
            key={f}
            type="button"
            className={`btn-chip ${activeFloor === f ? 'active' : ''}`}
            onClick={() => onFloorChange(f)}
          >
            F{f}
          </button>
        ))}
      </div>

      <div className="toolbar-group">
        <button
          type="button"
          className={`btn-chip ${overlays.showCoreRadii ? 'active' : ''}`}
          onClick={() => onToggleOverlay('showCoreRadii')}
          title="Toggle Base Core Radius Rings"
        >
          <Eye size={13} /> Radii
        </button>
        <button
          type="button"
          className={`btn-chip ${overlays.showHeatMap ? 'active' : ''}`}
          onClick={() => onToggleOverlay('showHeatMap')}
          title="Toggle Thermal Heat Highlights"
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
        <button
          type="button"
          className={`btn-chip ${showDependencyGraph ? 'active' : ''}`}
          onClick={onToggleDependencyGraph}
          title="Open Item Dependency Graph (I)"
        >
          <Network size={13} /> Item Graph
        </button>
        <button
          type="button"
          className={`btn-chip ${showFlowPlanner ? 'active' : ''}`}
          onClick={onToggleFlowPlanner}
          title="Open Production Flow Planner (P)"
        >
          <Workflow size={13} /> Flow Planner
        </button>
      </div>

      <div className="toolbar-group">
        <button
          type="button"
          className="btn-action"
          onClick={onClearBase}
          title="Start a new blank base"
        >
          <FilePlus size={13} /> New
        </button>
        <button type="button" className="btn-action" onClick={onLoadSample}>
          <Sparkles size={13} /> Sample
        </button>
        <button type="button" className="btn-action" onClick={onExportDesign}>
          <Download size={13} /> Save JSON
        </button>
        <button
          type="button"
          className="btn-action"
          onClick={() => designFileRef.current?.click()}
        >
          <FolderOpen size={13} /> Load JSON
        </button>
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
        <button
          type="button"
          className="btn-action"
          onClick={onExportCatalog}
          title="Export Game Catalog JSON for editing"
        >
          <Download size={13} /> Catalog
        </button>
        <button
          type="button"
          className="btn-action"
          onClick={() => catalogFileRef.current?.click()}
          title="Import Custom Patch Catalog JSON"
        >
          <Upload size={13} /> Patch
        </button>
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
        {isCustomCatalog && (
          <button
            type="button"
            className="btn-action warn"
            onClick={onResetCatalog}
            title="Reset to bundled default catalog"
          >
            <RotateCcw size={13} /> Reset Data
          </button>
        )}
        <button
          type="button"
          className="btn-action"
          onClick={onToggleShortcuts}
          title="Keyboard Shortcuts (?)"
        >
          <Keyboard size={13} /> ?
        </button>
      </div>
    </header>
  );
};
