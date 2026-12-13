'use client';

import { useEffect, useRef, useState } from 'react';
import { Lock, Send, Sparkles } from 'lucide-react';
import { getPromptCardPhase } from '@/lib/prompts';
import { WIDGET_SURFACE_META } from '@/lib/widgets';
import type {
  DailyPromptState,
  RoomMember,
  WidgetSize,
  WidgetSurface,
} from '@/types/mochi';

interface DailyPromptCardProps {
  promptState: DailyPromptState | null;
  me: RoomMember;
  partner: RoomMember | null;
  onSubmitAnswer: (answer: string) => Promise<void>;
  size?: WidgetSize;
  surface?: WidgetSurface;
  showCategoryBadge?: boolean;
  autoFocusInput?: boolean;
}

const CATEGORY_BADGE: Record<string, string> = {
  practical: 'bg-[#F0FAF5] text-[#2F6F54]',
  playful: 'bg-[#FFF8D6] text-[#8B6415]',
  sweet: 'bg-[#FFF0F2] text-[#B84A5B]',
  deep: 'bg-[#F5F1FC] text-[#634894]',
};

export function DailyPromptCard({
  promptState,
  me,
  partner,
  onSubmitAnswer,
  size = 'standard',
  surface = 'default',
  showCategoryBadge = true,
  autoFocusInput = false,
}: DailyPromptCardProps) {
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (autoFocusInput) {
      inputRef.current?.focus();
    }
  }, [autoFocusInput]);

  const surfaceMeta = WIDGET_SURFACE_META[surface] || WIDGET_SURFACE_META.default;
  const padClass =
    size === 'compact'
      ? 'px-3 py-2'
      : size === 'expanded'
      ? 'px-4 py-3.5'
      : 'px-3.5 py-3';

  if (!promptState) {
    return (
      <div
        style={{ backgroundColor: surfaceMeta.bg, borderColor: surfaceMeta.border }}
        className="border rounded-[var(--card-radius)] p-3 text-xs text-[#7C726A] shrink-0"
      >
        Loading today&apos;s check-in prompt...
      </div>
    );
  }

  const phase = getPromptCardPhase(promptState);
  const partnerName = partner?.display_name || 'Your partner';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    setSubmitting(true);
    try {
      await onSubmitAnswer(cleaned);
      setDraft('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      style={{
        backgroundColor: surfaceMeta.bg,
        borderColor: surfaceMeta.border,
      }}
      className={`border rounded-[var(--card-radius)] shadow-2xs shrink-0 transition-colors ${padClass}`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          {showCategoryBadge && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                CATEGORY_BADGE[promptState.category] || CATEGORY_BADGE.sweet
              }`}
            >
              Today&apos;s Question
            </span>
          )}
          {phase === 'partner_ready' && (
            <span className="text-[11px] font-semibold text-[#C74B5B] animate-pulse">
              {partnerName} answered! Reply to reveal ✨
            </span>
          )}
        </div>
        {phase !== 'revealed' && (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#7C726A]">
            <Lock className="w-2.5 h-2.5" />
            Hidden until both reply
          </span>
        )}
      </div>

      <p
        className={`${
          size === 'expanded' ? 'text-sm' : 'text-[13px]'
        } font-bold text-[#2D2926] leading-snug mb-2`}
      >
        {promptState.question}
      </p>

      {(phase === 'unanswered' || phase === 'partner_ready') && (
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            maxLength={400}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a quick 15-second reply..."
            className="flex-1 min-h-[42px] px-3 py-2 text-xs rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
          />
          <button
            type="submit"
            disabled={submitting || !draft.trim()}
            className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold flex items-center gap-1 shrink-0 active:scale-95 transition disabled:opacity-50"
          >
            <Send className="w-3 h-3" />
            {submitting ? '...' : 'Lock In'}
          </button>
        </form>
      )}

      {phase === 'waiting' && (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] px-3 py-2">
          <p className="text-xs text-[#2D2926] truncate">
            <span className="mr-1">{me.avatar_emoji}</span>
            {promptState.my_answer}
          </p>
          <span className="text-[11px] font-semibold text-[#7C726A] shrink-0">
            Waiting for {partnerName}…
          </span>
        </div>
      )}

      {phase === 'revealed' && (
        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2">
          <div className="rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] px-2.5 py-2">
            <p className="text-[10px] font-bold text-[#7C726A] mb-0.5">
              {me.avatar_emoji} {me.display_name}
            </p>
            <p className="text-xs text-[#2D2926] leading-snug break-words">
              {promptState.my_answer}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FFF0F2]/55 border border-[#F8CFD5] px-2.5 py-2">
            <p className="text-[10px] font-bold text-[#B84A5B] flex items-center gap-1 mb-0.5">
              <span>
                {partner?.avatar_emoji || '🍓'} {partnerName}
              </span>
              <Sparkles className="w-2.5 h-2.5" />
            </p>
            <p className="text-xs text-[#2D2926] leading-snug break-words">
              {promptState.partner_answer}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}