import { describe, expect, it } from 'vitest';
import { buildPushPayload, isSubscriptionExpiredError } from './push';

describe('push helpers', () => {
  it('builds distinct notification payloads for all ping kinds including note and task reminders', () => {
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

    const note = buildPushPayload('note', 'Mina', 'Buy matcha!');
    expect(note.tag).toBe('mochi-note');
    expect(note.title).toContain('Note from Mina');
    expect(note.body).toBe('Buy matcha!');
    expect(note.url).toBe('/?action=note');

    const reminder = buildPushPayload('task', 'Mochi Reminder', 'Pay rent · Due in 30m');
    expect(reminder.tag).toBe('mochi-task');
    expect(reminder.title).toContain('Reminder');
    expect(reminder.url).toBe('/?action=tasks');

    const letter = buildPushPayload('letter', 'Mina', 'Open your anniversary gift!');
    expect(letter.tag).toBe('mochi-letter');
    expect(letter.title).toContain('Mina');
    expect(letter.url).toBe('/?action=letter');
  });

  it('detects 404 and 410 expired push subscription errors', () => {
    expect(isSubscriptionExpiredError({ statusCode: 410 })).toBe(true);
    expect(isSubscriptionExpiredError({ statusCode: 404 })).toBe(true);
    expect(isSubscriptionExpiredError({ statusCode: 500 })).toBe(false);
    expect(isSubscriptionExpiredError(null)).toBe(false);
  });
});