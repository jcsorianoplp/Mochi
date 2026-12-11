import { describe, expect, it } from 'vitest';
import { buildPushPayload, isSubscriptionExpiredError } from './push';

describe('push helpers', () => {
  it('builds distinct notification payloads for each ping kind', () => {
    const nudge = buildPushPayload('nudge', 'Mina');
    expect(nudge.title).toContain('Mina');
    expect(nudge.vibrate).toEqual([80, 50, 80, 50, 180]);

    const status = buildPushPayload('status', 'Mina', '🏠 Heading home');
    expect(status.body).toBe('🏠 Heading home');

    const doodle = buildPushPayload('doodle', 'Carl', 'New heart!');
    expect(doodle.tag).toBe('mochi-doodle');

    const prompt = buildPushPayload('prompt', 'Mina');
    expect(prompt.tag).toBe('mochi-prompt');
  });

  it('detects 404 and 410 expired push subscription errors', () => {
    expect(isSubscriptionExpiredError({ statusCode: 410 })).toBe(true);
    expect(isSubscriptionExpiredError({ statusCode: 404 })).toBe(true);
    expect(isSubscriptionExpiredError({ statusCode: 500 })).toBe(false);
    expect(isSubscriptionExpiredError(null)).toBe(false);
  });
});
