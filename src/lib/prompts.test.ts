import { describe, expect, it } from 'vitest';
import { getLocalDateString, getPromptCardPhase, pickDemoPrompt } from './prompts';
import type { DailyPromptState } from '@/types/mochi';

const basePrompt: DailyPromptState = {
  prompt_id: 1,
  question: 'What are you craving this week?',
  category: 'practical',
  prompt_date: '2026-12-11',
  my_answer: null,
  my_answered_at: null,
  partner_answered: false,
  partner_answer: null,
  partner_answered_at: null,
  revealed: false,
};

describe('prompts helpers', () => {
  it('computes YYYY-MM-DD in Asia/Manila timezone', () => {
    // 2026-12-11T17:30:00Z is 2026-12-12 01:30 in UTC+8 (Asia/Manila)
    const d = new Date('2026-12-11T17:30:00Z');
    expect(getLocalDateString('Asia/Manila', d)).toBe('2026-12-12');
    expect(getLocalDateString('UTC', d)).toBe('2026-12-11');
  });

  it('evaluates all 4 prompt card phases accurately', () => {
    expect(getPromptCardPhase(basePrompt)).toBe('unanswered');
    expect(
      getPromptCardPhase({ ...basePrompt, partner_answered: true })
    ).toBe('partner_ready');
    expect(
      getPromptCardPhase({ ...basePrompt, my_answer: 'Ramen!' })
    ).toBe('waiting');
    expect(
      getPromptCardPhase({
        ...basePrompt,
        my_answer: 'Ramen!',
        partner_answered: true,
        partner_answer: 'Sushi!',
        revealed: true,
      })
    ).toBe('revealed');
  });

  it('picks a deterministic demo prompt for a given date', () => {
    const p1 = pickDemoPrompt('2026-12-11');
    const p2 = pickDemoPrompt('2026-12-11');
    expect(p1.id).toBe(p2.id);
    expect(p1.question.length).toBeGreaterThan(5);
  });
});
