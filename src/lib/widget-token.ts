import crypto from 'node:crypto';
import type {
  BoardTheme,
  DailyPromptState,
  Room,
  RoomMember,
  WidgetCardConfig,
  WidgetFeedSnapshot,
} from '@/types/mochi';
import { normalizeSharedWidgets, VALID_THEMES } from '@/lib/widgets';

export const DEFAULT_WIDGET_CARD_CONFIG: WidgetCardConfig = {
  size: 'medium',
  theme: 'classic',
  show: 'combo',
};

export function generateRawWidgetToken(): string {
  return `mch_${crypto.randomBytes(24).toString('base64url')}`;
}

export function hashWidgetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

export function normalizeWidgetCardConfig(raw: unknown): WidgetCardConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_WIDGET_CARD_CONFIG };
  }
  const obj = raw as Record<string, unknown>;
  const size = obj.size === 'small' || obj.size === 'medium' ? obj.size : 'medium';
  const theme = VALID_THEMES.includes(obj.theme as BoardTheme)
    ? (obj.theme as BoardTheme)
    : 'classic';
  const show =
    obj.show === 'combo' ||
    obj.show === 'status' ||
    obj.show === 'note' ||
    obj.show === 'prompt'
      ? obj.show
      : 'combo';
  return { size, theme, show };
}

export function buildSanitizedWidgetSnapshot(input: {
  room: Pick<Room, 'name' | 'shared_widgets'>;
  me: RoomMember;
  partner: RoomMember | null;
  prompt?: Pick<
    DailyPromptState,
    'question' | 'my_answer' | 'partner_answered' | 'revealed'
  > | null;
  nowIso?: string;
}): WidgetFeedSnapshot {
  const shared = normalizeSharedWidgets(input.room.shared_widgets);
  const miniNote = shared.miniNote?.text?.trim()
    ? {
        text: shared.miniNote.text.trim(),
        updatedByName: shared.miniNote.updated_by_name || null,
        updatedAt: shared.miniNote.updated_at || null,
      }
    : null;

  // NEVER expose partner_answer or my_answer in external widget feed
  const dailyPrompt = input.prompt
    ? {
        question: input.prompt.question,
        myAnswered: Boolean(input.prompt.my_answer),
        partnerAnswered: Boolean(input.prompt.partner_answered),
        revealed: Boolean(input.prompt.revealed),
      }
    : null;

  return {
    roomName: input.room.name || 'Mochi',
    updatedAt: input.nowIso || new Date().toISOString(),
    me: {
      displayName: input.me.display_name,
      avatarEmoji: input.me.avatar_emoji,
      statusEmoji: input.me.status_emoji,
      statusLabel: input.me.status_label,
      statusUpdatedAt: input.me.status_updated_at,
    },
    partner: input.partner
      ? {
          displayName: input.partner.display_name,
          avatarEmoji: input.partner.avatar_emoji,
          statusEmoji: input.partner.status_emoji,
          statusLabel: input.partner.status_label,
          statusUpdatedAt: input.partner.status_updated_at,
        }
      : null,
    miniNote,
    dailyPrompt,
  };
}