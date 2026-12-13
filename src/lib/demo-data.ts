import { getLocalDateString, pickDemoPrompt } from '@/lib/prompts';
import { getDefaultWidgetPreferences } from '@/lib/widgets';
import { DEFAULT_NOTIFICATION_PREFS } from '@/lib/notifications';
import type {
  CanvasState,
  DailyPromptState,
  DoodleArchiveItem,
  PromptJournalEntry,
  Room,
  RoomMember,
  StatusPreset,
} from '@/types/mochi';

export const DEMO_ROOM_ID = 'demo-mochi-room';
export const DEMO_ME_ID = 'demo-user-me';
export const DEMO_PARTNER_ID = 'demo-user-partner';

export function createDemoBundle() {
  const now = new Date();
  const fiveMinsAgo = new Date(now.getTime() - 5 * 60 * 1000).toISOString();
  const twelveMinsAgo = new Date(now.getTime() - 12 * 60 * 1000).toISOString();
  const dateStr = getLocalDateString('Asia/Manila', now);
  const todayPrompt = pickDemoPrompt(dateStr);

  const room: Room = {
    id: DEMO_ROOM_ID,
    invite_code: 'MOCH26',
    name: 'Our Mochi',
    timezone: 'Asia/Manila',
    created_at: now.toISOString(),
    shared_widgets: {
      miniNote: {
        text: 'Pick up strawberry milk & oat matcha on the way home 🍓🍵',
        updated_by: DEMO_PARTNER_ID,
        updated_by_name: 'Mina',
        updated_at: fiveMinsAgo,
      },
    },
  };

  const me: RoomMember = {
    user_id: DEMO_ME_ID,
    room_id: DEMO_ROOM_ID,
    display_name: 'You',
    avatar_emoji: '🍡',
    accent_color: '#F4A5AE',
    status_emoji: '✨',
    status_label: 'Free to chat',
    status_updated_at: twelveMinsAgo,
    last_pinged_at: null,
    joined_at: now.toISOString(),
    widget_preferences: getDefaultWidgetPreferences(),
    notification_prefs: { ...DEFAULT_NOTIFICATION_PREFS },
  };

  const partner: RoomMember = {
    user_id: DEMO_PARTNER_ID,
    room_id: DEMO_ROOM_ID,
    display_name: 'Mina',
    avatar_emoji: '🍓',
    accent_color: '#A7D7C5',
    status_emoji: '🏠',
    status_label: 'Heading home',
    status_updated_at: fiveMinsAgo,
    last_pinged_at: null,
    joined_at: now.toISOString(),
    widget_preferences: getDefaultWidgetPreferences(),
    notification_prefs: { ...DEFAULT_NOTIFICATION_PREFS },
  };

  const presets: StatusPreset[] = [
    { id: 'p-1', room_id: DEMO_ROOM_ID, user_id: DEMO_ME_ID, emoji: '🏠', label: 'Heading home', sort_order: 0 },
    { id: 'p-2', room_id: DEMO_ROOM_ID, user_id: DEMO_ME_ID, emoji: '📚', label: 'In class', sort_order: 1 },
    { id: 'p-3', room_id: DEMO_ROOM_ID, user_id: DEMO_ME_ID, emoji: '🍜', label: 'Eating', sort_order: 2 },
    { id: 'p-4', room_id: DEMO_ROOM_ID, user_id: DEMO_ME_ID, emoji: '🫂', label: 'Need a hug', sort_order: 3 },
    { id: 'p-5', room_id: DEMO_ROOM_ID, user_id: DEMO_ME_ID, emoji: '💭', label: 'Miss you', sort_order: 4 },
    { id: 'p-6', room_id: DEMO_ROOM_ID, user_id: DEMO_ME_ID, emoji: '🎧', label: 'Focusing', sort_order: 5 },
    { id: 'p-7', room_id: DEMO_ROOM_ID, user_id: DEMO_ME_ID, emoji: '😴', label: 'Sleeping', sort_order: 6 },
    { id: 'p-8', room_id: DEMO_ROOM_ID, user_id: DEMO_ME_ID, emoji: '✨', label: 'Free to chat', sort_order: 7 },
  ];

  const canvas: CanvasState = {
    room_id: DEMO_ROOM_ID,
    paper_color: '#FFFDF5',
    updated_by: DEMO_PARTNER_ID,
    updated_at: fiveMinsAgo,
    stickers: [],
    strokes: [
      {
        id: 'demo-heart-1',
        color: '#E46E7D',
        size: 14,
        authorId: DEMO_PARTNER_ID,
        points: [
          { x: 500, y: 310, p: 0.6 },
          { x: 465, y: 245, p: 0.7 },
          { x: 390, y: 235, p: 0.7 },
          { x: 350, y: 295, p: 0.65 },
          { x: 380, y: 390, p: 0.7 },
          { x: 500, y: 490, p: 0.75 },
          { x: 620, y: 390, p: 0.7 },
          { x: 650, y: 295, p: 0.65 },
          { x: 610, y: 235, p: 0.7 },
          { x: 535, y: 245, p: 0.7 },
          { x: 500, y: 310, p: 0.6 },
        ],
      },
      {
        id: 'demo-smile-1',
        color: '#4D8B6F',
        size: 10,
        authorId: DEMO_PARTNER_ID,
        points: [
          { x: 250, y: 560, p: 0.5 },
          { x: 310, y: 585, p: 0.6 },
          { x: 380, y: 565, p: 0.6 },
          { x: 445, y: 585, p: 0.6 },
          { x: 510, y: 565, p: 0.6 },
          { x: 580, y: 585, p: 0.6 },
          { x: 660, y: 565, p: 0.6 },
          { x: 745, y: 580, p: 0.5 },
        ],
      },
    ],
  };

  const prompt: DailyPromptState = {
    prompt_id: todayPrompt.id,
    question: todayPrompt.question,
    category: todayPrompt.category,
    prompt_date: dateStr,
    my_answer: null,
    my_answered_at: null,
    partner_answered: true,
    partner_answer: null,
    partner_answered_at: null,
    revealed: false,
  };

  const journal: PromptJournalEntry[] = [
    {
      prompt_date: new Date(now.getTime() - 86400000).toISOString().slice(0, 10),
      question: 'What snack should we definitely keep stocked at all times?',
      category: 'practical',
      responses: [
        {
          user_id: DEMO_ME_ID,
          display_name: 'You',
          avatar_emoji: '🍡',
          answer: 'Matcha KitKats and chilled mango slices!',
          created_at: new Date(now.getTime() - 86400000).toISOString(),
        },
        {
          user_id: DEMO_PARTNER_ID,
          display_name: 'Mina',
          avatar_emoji: '🍓',
          answer: 'Strawberry milk + sea salt potato chips',
          created_at: new Date(now.getTime() - 85000000).toISOString(),
        },
      ],
    },
  ];

  const archive: DoodleArchiveItem[] = [];

  return { room, me, partner, presets, canvas, prompt, journal, archive };
}