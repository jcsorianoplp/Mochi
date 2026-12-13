import { describe, expect, it } from 'vitest';
import { buildPushPayload, isSubscriptionExpiredError } from './push';

describe('push helpers', () => {
  it('builds distinct notification payloads for all 5 ping kinds', () => {
    const nudge = buildPushPayload('nudge', 'Mina', undefined, { forceAlert: true });
    expect(nudge.title).toContain('Mina');
    expect(nudge.vibrate).toEqual([80, 50, 80, 50, 180]);
    expect(nudge.forceAlert).toBe(true);

    const status = buildPushPayload('status', 'Mina', '🏠 Heading home');
    expect(status.body).toBe('🏠 Heading home');
    expect(status.kind).toBe('status');

    const doodle = buildPushPayload('doodle', 'Carl', 'New heart!');
    expect(doodle.tag).toBe('mochi-doodle');
    expect(doodle.url).toBe('/?action=draw');

    const prompt = buildPushPayload('prompt', 'Mina');
    expect(prompt.tag).toBe('mochi-prompt');
    expect(prompt.url).toBe('/?action=prompt');

    const note = buildPushPayload('note', 'Mina', 'Buy matcha!');
    expect(note.tag).toBe('mochi-note');
    expect(note.url).toBe('/?action=note');
    expect(note.body).toBe('Buy matcha!');
  });

  it('detects 404 and 410 expired push subscription errors', () => {
    expect(isSubscriptionExpiredError({ statusCode: 410 })).toBe(true);
    expect(isSubscriptionExpiredError({ statusCode: 404 })).toBe(true);
    expect(isSubscriptionExpiredError({ statusCode: 500 })).toBe(false);
    expect(isSubscriptionExpiredError(null)).toBe(false);
  });
});