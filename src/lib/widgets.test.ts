import { describe, expect, it } from 'vitest';
import {
  getDefaultWidgetPreferences,
  normalizeSharedWidgets,
  normalizeWidgetPreferences,
  reorderWidget,
  toggleWidget,
  updateWidgetConfig,
} from './widgets';

describe('widgets registry and preferences (v2)', () => {
  it('places Shared Note at top before Fridge Sticky Note and Task Tracker below Status Pills', () => {
    const prefs = getDefaultWidgetPreferences();
    expect(prefs.version).toBe(2);
    expect(prefs.density).toBe('auto');
    expect(prefs.theme).toBe('classic');
    expect(prefs.widgets.map((w) => w.id)).toEqual([
      'presence',
      'mini_note',
      'canvas',
      'status_pills',
      'task_tracker',
    ]);
  });

  it('migrates legacy v1 prefs to v2 order while preserving theme and tint', () => {
    const migrated = normalizeWidgetPreferences({
      version: 1,
      density: 'compact',
      theme: 'matcha',
      widgets: [
        { id: 'presence', enabled: true, order: 0, size: 'standard', surface: 'default' },
        { id: 'canvas', enabled: true, order: 1, size: 'expanded', surface: 'butter' },
        { id: 'mini_note', enabled: true, order: 2, size: 'standard', surface: 'blush' },
        { id: 'daily_prompt', enabled: true, order: 4, size: 'standard', surface: 'default' },
      ],
    });

    expect(migrated.version).toBe(2);
    expect(migrated.density).toBe('compact');
    expect(migrated.theme).toBe('matcha');
    expect(migrated.widgets.map((w) => w.id)).toEqual([
      'presence',
      'mini_note',
      'canvas',
      'status_pills',
      'task_tracker',
    ]);
    expect(migrated.widgets.find((w) => w.id === 'mini_note')?.surface).toBe('blush');
    expect(migrated.widgets.find((w) => w.id === 'canvas')?.size).toBe('expanded');
  });

  it('reorders, toggles, and updates individual widget configs safely', () => {
    const base = getDefaultWidgetPreferences().widgets;
    const movedUp = reorderWidget(base, 'task_tracker', 'up');
    expect(movedUp.map((w) => w.id)).toEqual([
      'presence',
      'mini_note',
      'canvas',
      'task_tracker',
      'status_pills',
    ]);

    const toggled = toggleWidget(movedUp, 'task_tracker');
    expect(toggled.find((w) => w.id === 'task_tracker')?.enabled).toBe(false);

    // Prevent disabling the last remaining enabled widget
    let reduced = toggled;
    for (const id of ['canvas', 'status_pills', 'mini_note', 'presence'] as const) {
      reduced = toggleWidget(reduced, id);
    }
    expect(reduced.filter((w) => w.enabled)).toHaveLength(1);

    const updated = updateWidgetConfig(base, 'canvas', {
      size: 'expanded',
      surface: 'butter',
      options: { showDotGrid: false },
    });
    const canvasWidget = updated.find((w) => w.id === 'canvas');
    expect(canvasWidget?.size).toBe('expanded');
    expect(canvasWidget?.surface).toBe('butter');
    expect(canvasWidget?.options?.showDotGrid).toBe(false);
  });

  it('normalizes shared mini-note widget data up to 240 chars', () => {
    const longText = 'a'.repeat(300);
    const shared = normalizeSharedWidgets({
      miniNote: {
        text: longText,
        updated_by: 'u1',
        updated_by_name: 'Mina',
        updated_at: '2026-12-13T00:00:00Z',
      },
    });
    expect(shared.miniNote?.text).toHaveLength(240);
    expect(shared.miniNote?.updated_by_name).toBe('Mina');
  });
});