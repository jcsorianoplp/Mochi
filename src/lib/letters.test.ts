import { describe, expect, it } from 'vitest';
import {
  getUnopenedUnlockedLetters,
  getWaitingPartnerLetters,
  isLetterLockedForUser,
  normalizeLetterPhotos,
  validateLetterDraft,
} from './letters';
import type { AnniversaryLetter } from '@/types/mochi';

const makeLetter = (overrides: Partial<AnniversaryLetter> = {}): AnniversaryLetter => ({
  id: 'l-1',
  room_id: 'r-1',
  sender_id: 'partner',
  title: 'Happy 1st Anniversary!',
  occasion_label: 'Anniversary',
  body: 'Thank you for every little laugh this year.',
  photos: [],
  gift_theme: 'strawberry',
  delivery_mode: 'instant',
  sent_at: '2026-12-21T00:00:00Z',
  unlocked_at: '2026-12-21T00:00:00Z',
  opened_at: null,
  created_at: '2026-12-21T00:00:00Z',
  ...overrides,
});

describe('anniversary letter helpers', () => {
  it('validates title, body, and 4-photo limit', () => {
    expect(validateLetterDraft({ title: '', body: 'Hi' })).toContain('title');
    expect(validateLetterDraft({ title: 'Hi', body: '  ' })).toContain('note');
    expect(validateLetterDraft({ title: 'Hi', body: 'Love you', photosCount: 5 })).toContain('4');
    expect(validateLetterDraft({ title: 'Happy Anniversary', body: 'Love you!', photosCount: 4 })).toBeNull();
  });

  it('normalizes up to 4 Polaroid photos with default tilt and trimmed captions', () => {
    const raw = [0, 1, 2, 3, 4].map((i) => ({
      id: `p-${i}`,
      path: `room/letters/l-1/p-${i}.webp`,
      caption: `  Memory ${i}  `,
    }));
    const photos = normalizeLetterPhotos(raw);
    expect(photos).toHaveLength(4);
    expect(photos[0].caption).toBe('Memory 0');
    expect(typeof photos[0].rotation).toBe('number');
  });

  it('filters locked, waiting, and unopened unlocked letters correctly', () => {
    const list: AnniversaryLetter[] = [
      makeLetter({ id: 'unopened', unlocked_at: '2026-12-21T01:00:00Z', opened_at: null }),
      makeLetter({ id: 'opened', unlocked_at: '2026-12-21T01:00:00Z', opened_at: '2026-12-21T02:00:00Z' }),
      makeLetter({ id: 'waiting', delivery_mode: 'wait_together', unlocked_at: null }),
      makeLetter({ id: 'mine', sender_id: 'me', delivery_mode: 'wait_together', unlocked_at: null }),
    ];

    expect(isLetterLockedForUser(list[2], 'me')).toBe(true);
    expect(isLetterLockedForUser(list[3], 'me')).toBe(false);
    expect(getUnopenedUnlockedLetters(list, 'me').map((l) => l.id)).toEqual(['unopened']);
    expect(getWaitingPartnerLetters(list, 'me').map((l) => l.id)).toEqual(['waiting']);
  });
});
