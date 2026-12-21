import type {
  AnniversaryLetter,
  GiftTheme,
  LetterPhoto,
} from '@/types/mochi';

export const MAX_LETTER_PHOTOS = 4;
export const POLAROID_ROTATIONS = [-3, 2.5, -2, 3] as const;

export const OCCASION_PRESETS = [
  'Anniversary',
  'Monthsary',
  'Love Letter',
  'Birthday',
  'Milestone',
] as const;

export interface GiftThemeStyle {
  label: string;
  boxBg: string;
  boxBorder: string;
  lidBg: string;
  ribbonBg: string;
  badgeBg: string;
  badgeText: string;
  confettiColors: string[];
}

export const GIFT_THEME_META: Record<GiftTheme, GiftThemeStyle> = {
  strawberry: {
    label: 'Strawberry',
    boxBg: '#FFE3E8',
    boxBorder: '#F4A5AE',
    lidBg: '#FFD0D8',
    ribbonBg: '#E46E7D',
    badgeBg: '#FFF0F2',
    badgeText: '#B84A5B',
    confettiColors: ['#E46E7D', '#F4A5AE', '#FFE7A0', '#A7D7C5'],
  },
  matcha: {
    label: 'Matcha',
    boxBg: '#DDF3E8',
    boxBorder: '#97CFB6',
    lidBg: '#C8EBD9',
    ribbonBg: '#4D8B6F',
    badgeBg: '#F0FAF5',
    badgeText: '#2F6F54',
    confettiColors: ['#4D8B6F', '#A7D7C5', '#F4A5AE', '#FFE7A0'],
  },
  butter: {
    label: 'Butter',
    boxBg: '#FFF1BF',
    boxBorder: '#EBCB6F',
    lidBg: '#FFE799',
    ribbonBg: '#D49A2A',
    badgeBg: '#FFF8D6',
    badgeText: '#8B6415',
    confettiColors: ['#E2B44B', '#FFE7A0', '#F4A5AE', '#A7D7C5'],
  },
  lavender: {
    label: 'Lavender',
    boxBg: '#EAE3FA',
    boxBorder: '#C6B7E8',
    lidBg: '#DDD2F5',
    ribbonBg: '#7E64B5',
    badgeBg: '#F5F1FC',
    badgeText: '#634894',
    confettiColors: ['#8E6AA8', '#C6B7E8', '#F4A5AE', '#FFE7A0'],
  },
};

export function normalizeLetterPhotos(raw: unknown): LetterPhoto[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, MAX_LETTER_PHOTOS)
    .map((item, idx): LetterPhoto | null => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' && obj.id ? obj.id : `photo-${idx}`;
      const path = typeof obj.path === 'string' ? obj.path : '';
      const signedUrl =
        typeof obj.signedUrl === 'string' ? obj.signedUrl : undefined;
      if (!path && !signedUrl) return null;
      const rotation =
        typeof obj.rotation === 'number' && Number.isFinite(obj.rotation)
          ? Math.max(-8, Math.min(8, obj.rotation))
          : POLAROID_ROTATIONS[idx % POLAROID_ROTATIONS.length];
      const caption =
        typeof obj.caption === 'string' ? obj.caption.trim().slice(0, 60) : '';
      return { id, path, caption, rotation, ...(signedUrl ? { signedUrl } : {}) };
    })
    .filter((p): p is LetterPhoto => p !== null);
}

export function validateLetterDraft(input: {
  title: string;
  body: string;
  photosCount?: number;
}): string | null {
  if (input.title.trim().length === 0) {
    return 'Give your letter a sweet title first.';
  }
  if (input.title.trim().length > 80) {
    return 'Title must be 80 characters or fewer.';
  }
  if (input.body.trim().length === 0) {
    return 'Write at least a short note inside your letter.';
  }
  if (input.body.trim().length > 6000) {
    return 'Letter body must be 6,000 characters or fewer.';
  }
  if ((input.photosCount ?? 0) > MAX_LETTER_PHOTOS) {
    return `You can attach up to ${MAX_LETTER_PHOTOS} Polaroid photos per letter.`;
  }
  return null;
}

export function isLetterLockedForUser(
  letter: Pick<AnniversaryLetter, 'sender_id' | 'unlocked_at'>,
  myUserId: string
): boolean {
  return letter.sender_id !== myUserId && !letter.unlocked_at;
}

export function getUnopenedUnlockedLetters(
  letters: AnniversaryLetter[],
  myUserId: string
): AnniversaryLetter[] {
  return letters.filter(
    (l) => l.sender_id !== myUserId && Boolean(l.unlocked_at) && !l.opened_at
  );
}

export function getWaitingPartnerLetters(
  letters: AnniversaryLetter[],
  myUserId: string
): AnniversaryLetter[] {
  return letters.filter((l) => l.sender_id !== myUserId && !l.unlocked_at);
}
