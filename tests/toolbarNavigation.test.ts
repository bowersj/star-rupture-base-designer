import { describe, expect, it } from 'vitest';
import {
  getToolbarLayoutForView,
  TOOLBAR_VIEWS,
  type AppView,
} from '../src/components/Toolbar';

describe('Dynamic Toolbar Layout & Workspace Navigation', () => {
  it('always exposes Base Designer, Flow Planner, and Item Graph in every view', () => {
    const allViews: AppView[] = ['map', 'planner', 'graph'];

    for (const view of allViews) {
      const layout = getToolbarLayoutForView(view);
      const ids = layout.availableViews.map((v) => v.id);
      expect(ids).toEqual(['map', 'planner', 'graph']);
      expect(layout.availableViews.find((v) => v.id === 'map')?.label).toBe(
        'Base Designer'
      );
      expect(layout.activeView).toBe(view);
    }
  });

  it('shows base-specific controls only when on the Base Designer view', () => {
    const mapLayout = getToolbarLayoutForView('map');
    expect(mapLayout.showBaseName).toBe(true);
    expect(mapLayout.showFloors).toBe(true);
    expect(mapLayout.showMapOverlays).toBe(true);
    expect(mapLayout.showBaseFileMenu).toBe(true);
    expect(mapLayout.showCatalogMenu).toBe(true);
    expect(mapLayout.showShortcutsButton).toBe(true);
  });

  it('hides base-specific controls on Flow Planner and Item Graph views', () => {
    for (const nonMapView of ['planner', 'graph'] as const) {
      const layout = getToolbarLayoutForView(nonMapView);
      expect(layout.showBaseName).toBe(false);
      expect(layout.showFloors).toBe(false);
      expect(layout.showMapOverlays).toBe(false);
      expect(layout.showBaseFileMenu).toBe(false);
      // Tucked-away catalog data menu and shortcuts remain accessible
      expect(layout.showCatalogMenu).toBe(true);
      expect(layout.showShortcutsButton).toBe(true);
    }
  });

  it('keeps TOOLBAR_VIEWS labels clear and distinct', () => {
    const labels = TOOLBAR_VIEWS.map((v) => v.label);
    expect(new Set(labels).size).toBe(3);
    expect(labels).toEqual(['Base Designer', 'Flow Planner', 'Item Graph']);
  });
});
