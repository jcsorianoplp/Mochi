export interface Room {
  id: string;
  invite_code: string;
  name: string;
  timezone: string;
  created_at: string;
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

export type PingKind = 'nudge' | 'status' | 'doodle' | 'prompt';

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
