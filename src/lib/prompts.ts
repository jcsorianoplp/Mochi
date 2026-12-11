import type { DailyPromptState, PromptCategory } from '@/types/mochi';

export type PromptCardPhase = 'unanswered' | 'waiting' | 'partner_ready' | 'revealed';

export function getLocalDateString(timezone = 'Asia/Manila', now = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(now);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fall back to UTC date string if an invalid timezone is passed.
  }
  return now.toISOString().slice(0, 10);
}

export function getPromptCardPhase(state: DailyPromptState): PromptCardPhase {
  if (state.revealed || (state.my_answer && state.partner_answered && state.partner_answer !== null)) {
    return 'revealed';
  }
  if (state.my_answer) {
    return 'waiting';
  }
  if (state.partner_answered) {
    return 'partner_ready';
  }
  return 'unanswered';
}

const DEMO_PROMPTS: { id: number; question: string; category: PromptCategory }[] = [
  { id: 1, question: 'What are you craving to eat this week?', category: 'practical' },
  { id: 2, question: 'What is a small win from today?', category: 'playful' },
  { id: 3, question: 'What moment today made you smile even a little?', category: 'sweet' },
  { id: 4, question: 'Coffee, tea, or sweet treat—what do you need right now?', category: 'practical' },
  { id: 5, question: 'If we teleported somewhere for dinner tonight, where?', category: 'playful' },
  { id: 6, question: 'What scent or sound instantly calms you down?', category: 'deep' },
  { id: 7, question: 'What song reminds you of me right now?', category: 'sweet' },
  { id: 8, question: 'How is your social battery right now, 1 to 10?', category: 'practical' },
];

export function pickDemoPrompt(dateStr: string): {
  id: number;
  question: string;
  category: PromptCategory;
} {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i += 1) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) >>> 0;
  }
  return DEMO_PROMPTS[hash % DEMO_PROMPTS.length];
}
