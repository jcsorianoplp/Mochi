import crypto from 'node:crypto';
import type {
  BoardTheme,
  Room,
  RoomMember,
  SharedTask,
  WidgetCardConfig,
  WidgetFeedSnapshot,
} from '@/types/mochi';
import {
  DEFAULT_WIDGET_CARD_CONFIG,
  normalizeSharedWidgets,
  VALID_THEMES,
} from '@/lib/widgets';
import { sortTasksForDisplay } from '@/lib/tasks';

export { DEFAULT_WIDGET_CARD_CONFIG };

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
    obj.show === 'tasks'
      ? obj.show
      : 'combo';
  return { size, theme, show };
}

export function buildSanitizedWidgetSnapshot(input: {
  room: Pick<Room, 'name' | 'shared_widgets'>;
  me: RoomMember;
  partner: RoomMember | null;
  tasks?: SharedTask[];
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

  const openTasks = sortTasksForDisplay(input.tasks || []).filter((t) => !t.completed);
  const nextTask =
    openTasks.length > 0
      ? {
          title: openTasks[0].title,
          dueAt: openTasks[0].due_at,
          openCount: openTasks.length,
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
    nextTask,
  };
}