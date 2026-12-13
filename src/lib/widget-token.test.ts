import { describe, expect, it } from 'vitest';
import {
  buildSanitizedWidgetSnapshot,
  generateRawWidgetToken,
  hashWidgetToken,
  normalizeWidgetCardConfig,
} from './widget-token';
import { createDemoBundle } from './demo-data';
import type { DailyPromptState } from '@/types/mochi';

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
    expect(normalizeWidgetCardConfig({ size: 'small', theme: 'strawberry', show: 'note' })).toEqual({
      size: 'small',
      theme: 'strawberry',
      show: 'note',
    });
    expect(normalizeWidgetCardConfig({ size: 'huge', theme: 'bad', show: 'x' })).toEqual({
      size: 'medium',
      theme: 'classic',
      show: 'combo',
    });
  });

  it('builds sanitized widget snapshot without leaking unrevealed answers', () => {
    const demo = createDemoBundle();
    const promptWithSecrets: DailyPromptState = {
      ...demo.prompt,
      partner_answer: 'TOP SECRET ANSWER',
      my_answer: 'MY SECRET ANSWER',
      revealed: false,
    };
    const snapshot = buildSanitizedWidgetSnapshot({
      room: demo.room,
      me: demo.me,
      partner: demo.partner,
      prompt: promptWithSecrets,
    });
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toContain('TOP SECRET ANSWER');
    expect(serialized).not.toContain('MY SECRET ANSWER');
    expect(snapshot.miniNote?.text).toContain('strawberry milk');
    expect(snapshot.partner?.displayName).toBe('Mina');
  });
});