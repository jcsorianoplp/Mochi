export type DensityPreference = 'auto' | 'compact' | 'comfortable' | 'spacious';
export type EffectiveDensity = 'compact' | 'comfortable' | 'spacious';
export type BoardTheme = 'classic' | 'strawberry' | 'matcha' | 'butter';

export type WidgetId =
  | 'presence'
  | 'mini_note'
  | 'canvas'
  | 'status_pills'
  | 'task_tracker';

export type WidgetSize = 'compact' | 'standard' | 'expanded';
export type WidgetSurface =
  | 'default'
  | 'cream'
  | 'blush'
  | 'matcha'
  | 'butter'
  | 'lavender';

export interface WidgetConfigItem {
  id: WidgetId;
  enabled: boolean;
  order: number;
  size: WidgetSize;
  surface: WidgetSurface;
  options?: Record<string, string | number | boolean>;
}

export interface UserWidgetPreferences {
  version: 2;
  density: DensityPreference;
  theme: BoardTheme;
  widgets: WidgetConfigItem[];
}

export interface NotificationPrefs {
  nudge: boolean;
  status: boolean;
  doodle: boolean;
  prompt: boolean;
  note: boolean;
  task: boolean;
  letter: boolean;
}

export type GiftTheme = 'strawberry' | 'matcha' | 'butter' | 'lavender';
export type LetterDeliveryMode = 'instant' | 'wait_together';

export interface LetterPhoto {
  id: string;
  path: string;
  caption?: string;
  rotation: number;
  signedUrl?: string;
}

export interface AnniversaryLetter {
  id: string;
  room_id: string;
  sender_id: string;
  title: string;
  occasion_label: string;
  body: string;
  photos: LetterPhoto[];
  gift_theme: GiftTheme;
  delivery_mode: LetterDeliveryMode;
  sent_at: string;
  unlocked_at: string | null;
  opened_at: string | null;
  created_at: string;
}

export interface MiniNoteData {
  text: string;
  updated_by: string | null;
  updated_by_name?: string | null;
  updated_at: string | null;
}

export interface SharedWidgetsData {
  miniNote?: MiniNoteData;
}

export type TaskAssignee = 'both' | 'creator' | 'partner';

export interface SharedTask {
  id: string;
  room_id: string;
  created_by: string | null;
  assigned_to: TaskAssignee;
  title: string;
  notes: string;
  due_at: string | null;
  reminder_enabled: boolean;
  reminder_offset_minutes: number;
  remind_at: string | null;
  reminder_sent_at: string | null;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WidgetCardConfig {
  size: 'small' | 'medium';
  theme: BoardTheme;
  show: 'combo' | 'status' | 'note' | 'tasks';
}

export interface WidgetFeedSnapshot {
  roomName: string;
  updatedAt: string;
  me: {
    displayName: string;
    avatarEmoji: string;
    statusEmoji: string;
    statusLabel: string;
    statusUpdatedAt: string;
  };
  partner: {
    displayName: string;
    avatarEmoji: string;
    statusEmoji: string;
    statusLabel: string;
    statusUpdatedAt: string;
  } | null;
  miniNote: {
    text: string;
    updatedByName: string | null;
    updatedAt: string | null;
  } | null;
  nextTask: {
    title: string;
    dueAt: string | null;
    openCount: number;
  } | null;
}

export interface Room {
  id: string;
  invite_code: string;
  name: string;
  timezone: string;
  created_at: string;
  shared_widgets?: SharedWidgetsData | null;
}

export interface RoomMember {
  user_id: string;
  room_id: string;
  display_name: string;
  avatar_emoji: string;
  accent_color: string;
  status_emoji: string;
  status_label: string;
  status_updated_at: string;
  last_pinged_at: string | null;
  joined_at: string;
  widget_preferences?: UserWidgetPreferences | null;
  notification_prefs?: NotificationPrefs | null;
}

export interface StatusPreset {
  id: string;
  room_id: string;
  user_id: string;
  emoji: string;
  label: string;
  sort_order: number;
}

export interface CanvasPoint {
  x: number;
  y: number;
  p?: number;
}

export interface CanvasStroke {
  id: string;
  points: CanvasPoint[];
  color: string;
  size: number;
  isEraser?: boolean;
  authorId: string;
}

export interface CanvasSticker {
  id: string;
  path: string;
  dataUrl?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  caption?: string;
}

export interface CanvasState {
  room_id: string;
  strokes: CanvasStroke[];
  stickers: CanvasSticker[];
  paper_color: string;
  updated_by: string | null;
  updated_at: string;
}

export interface DoodleArchiveItem {
  id: string;
  room_id: string;
  image_path: string;
  signedUrl?: string;
  caption: string;
  saved_by: string | null;
  created_at: string;
}

export type PromptCategory = 'practical' | 'playful' | 'sweet' | 'deep';

export interface DailyPromptState {
  prompt_id: number;
  question: string;
  category: PromptCategory;
  prompt_date: string;
  my_answer: string | null;
  my_answered_at: string | null;
  partner_answered: boolean;
  partner_answer: string | null;
  partner_answered_at: string | null;
  revealed: boolean;
}

export interface PromptJournalResponse {
  user_id: string;
  display_name: string;
  avatar_emoji: string;
  answer: string;
  created_at: string;
}

export interface PromptJournalEntry {
  prompt_date: string;
  question: string;
  category: PromptCategory;
  responses: PromptJournalResponse[];
}

export type PingKind = 'nudge' | 'status' | 'doodle' | 'prompt' | 'note' | 'task' | 'letter';

export interface PingEvent {
  id: string;
  room_id: string;
  sender_id: string;
  kind: PingKind;
  message: string;
  created_at: string;
}

export interface PushSubscriptionRecord {
  id: string;
  user_id: string;
  room_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string;
}