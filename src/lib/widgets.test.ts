import { describe, expect, it } from 'vitest';
import {
  getDefaultWidgetPreferences,
  normalizeSharedWidgets,
  normalizeWidgetPreferences,
  reorderWidget,
  toggleWidget,
  updateWidgetConfig,
} from './widgets';

describe('widgets registry and preferences', () => {
  it('returns 5 default v1 widgets in deterministic order', () => {
    const prefs = getDefaultWidgetPreferences();
    expect(prefs.version).toBe(1);
    expect(prefs.density).toBe('auto');
    expect(prefs.theme).toBe('classic');
    expect(prefs.widgets.map((w) => w.id)).toEqual([
      'presence',
      'canvas',
      'mini_note',
      'status_pills',
      'daily_prompt',
    ]);
  });

  it('normalizes partial or corrupted payloads safely', () => {
    const normalized = normalizeWidgetPreferences({
      density: 'invalid',
      theme: 'matcha',
      widgets: [
        { id: 'mini_note', enabled: true, order: 0, size: 'expanded', surface: 'blush' },
        { id: 'unknown_widget', enabled: true, order: 1 },
      ],
    });

    expect(normalized.density).toBe('auto');
    expect(normalized.theme).toBe('matcha');
    expect(normalized.widgets).toHaveLength(5);
    expect(normalized.widgets[0].id).toBe('mini_note');
    expect(normalized.widgets[0].size).toBe('expanded');
    expect(normalized.widgets[0].surface).toBe('blush');
  });

  it('reorders, toggles, and updates individual widget configs safely', () => {
    const base = getDefaultWidgetPreferences().widgets;
    const movedUp = reorderWidget(base, 'mini_note', 'up');
    expect(movedUp.map((w) => w.id)).toEqual([
      'presence',
      'mini_note',
      'canvas',
      'status_pills',
      'daily_prompt',
    ]);

    const toggled = toggleWidget(movedUp, 'mini_note');
    expect(toggled.find((w) => w.id === 'mini_note')?.enabled).toBe(false);

    // Prevent disabling the last remaining enabled widget
    let reduced = toggled;
    for (const id of ['canvas', 'status_pills', 'daily_prompt', 'presence'] as const) {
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

  it('normalizes shared mini-note widget data and enforces length cap', () => {
    const longText = 'a'.repeat(250);
    const shared = normalizeSharedWidgets({
      miniNote: {
        text: longText,
        updated_by: 'u1',
        updated_by_name: 'Mina',
        updated_at: '2026-12-13T00:00:00Z',
      },
    });
    expect(shared.miniNote?.text).toHaveLength(180);
    expect(shared.miniNote?.updated_by_name).toBe('Mina');
  });
});