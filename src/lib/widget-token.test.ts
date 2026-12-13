import { describe, expect, it } from 'vitest';
import {
  buildSanitizedWidgetSnapshot,
  generateRawWidgetToken,
  hashWidgetToken,
  normalizeWidgetCardConfig,
} from './widget-token';
import { createDemoBundle } from './demo-data';

describe('widget token and snapshot helpers', () => {
  it('generates prefixed tokens and deterministic SHA-256 hashes', () => {
    const t1 = generateRawWidgetToken();
    const t2 = generateRawWidgetToken();
    expect(t1.startsWith('mch_')).toBe(true);
    expect(t1).not.toBe(t2);
    expect(hashWidgetToken(t1)).toHaveLength(64);
    expect(hashWidgetToken(t1)).toBe(hashWidgetToken(`  ${t1}  `));
  });

  it('normalizes card config query options safely', () => {
    expect(normalizeWidgetCardConfig({ size: 'small', theme: 'strawberry', show: 'tasks' })).toEqual({
      size: 'small',
      theme: 'strawberry',
      show: 'tasks',
    });
    expect(normalizeWidgetCardConfig({ size: 'huge', theme: 'bad', show: 'prompt' })).toEqual({
      size: 'medium',
      theme: 'classic',
      show: 'combo',
    });
  });

  it('builds sanitized widget snapshot with Shared Note and next open Task', () => {
    const demo = createDemoBundle();
    const snapshot = buildSanitizedWidgetSnapshot({
      room: demo.room,
      me: demo.me,
      partner: demo.partner,
      tasks: demo.tasks,
    });
    expect(snapshot.miniNote?.text).toContain('strawberry milk');
    expect(snapshot.partner?.displayName).toBe('Mina');
    expect(snapshot.nextTask?.openCount).toBeGreaterThan(0);
  });
});