'use client';

import { memo, useEffect, useState } from 'react';
import { Bell, Check, Pencil, Pin, X } from 'lucide-react';
import { formatRelativeTime } from '@/lib/time';
import { WIDGET_SURFACE_META } from '@/lib/widgets';
import type { MiniNoteData, WidgetSize, WidgetSurface } from '@/types/mochi';

interface MiniNoteWidgetProps {
  note: MiniNoteData | null;
  size: WidgetSize;
  surface: WidgetSurface;
  handwritingFont: boolean;
  autoFocusEdit?: boolean;
  onSaveNote: (text: string) => Promise<void>;
}

export const MiniNoteWidget = memo(function MiniNoteWidget({
  note,
  size,
  surface,
  handwritingFont,
  autoFocusEdit = false,
  onSaveNote,
}: MiniNoteWidgetProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note?.text || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) {
      setDraft(note?.text || '');
    }
  }, [editing, note?.text]);

  useEffect(() => {
    if (autoFocusEdit) {
      setEditing(true);
    }
  }, [autoFocusEdit]);

  const surfaceMeta = WIDGET_SURFACE_META[surface] || WIDGET_SURFACE_META.default;
  const paddingClass =
    size === 'compact'
      ? 'px-3 py-2'
      : size === 'expanded'
      ? 'px-4 py-3.5'
      : 'px-3.5 py-2.5';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveNote(draft.trim());
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      style={{
        backgroundColor: surfaceMeta.bg,
        borderColor: surfaceMeta.border,
      }}
      className={`widget-contain border rounded-[var(--card-radius)] shadow-2xs shrink-0 transition-colors ${paddingClass}`}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <Pin className="w-3.5 h-3.5 text-[#E46E7D] shrink-0" />
          <span className="text-[11px] font-bold uppercase tracking-wide text-[#2D2926] truncate">
            Shared Note
          </span>
          {note?.updated_at && (
            <span className="text-[10px] text-[#7C726A]/85 truncate">
              · {note.updated_by_name || 'Updated'} {formatRelativeTime(note.updated_at)}
            </span>
          )}
        </div>

        {!editing ? (
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label="Edit Shared Note"
            className="min-h-[34px] min-w-[34px] px-2.5 py-1 rounded-xl bg-[#FAF7F2]/85 border border-[#EAE2D6] text-[11px] font-semibold text-[#2D2926] flex items-center justify-center gap-1 hover:border-[#F4A5AE] active:scale-95 transition-transform shrink-0"
          >
            <Pencil className="w-3 h-3" />
            <span>Edit</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraft(note?.text || '');
              setEditing(false);
            }}
            aria-label="Cancel editing note"
            className="min-h-[34px] min-w-[34px] rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#7C726A] flex items-center justify-center active:scale-95 transition-transform shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={handleSubmit} className="animate-panel-reveal space-y-2 mt-1.5">
          <textarea
            rows={size === 'compact' ? 2 : 3}
            maxLength={240}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a note for your partner — shows on their notification & Home-Screen widget..."
            autoFocus
            className="w-full px-3 py-2 text-sm rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE] resize-none"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#7C726A] inline-flex items-center gap-1">
              <Bell className="w-3 h-3 text-[#E46E7D] shrink-0" />
              {draft.length}/240 · Notifies partner &amp; updates widget
            </span>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-transform disabled:opacity-50 shrink-0"
            >
              <Check className="w-3.5 h-3.5 text-[#A7D7C5]" />
              {saving ? 'Saving...' : 'Save Note'}
            </button>
          </div>
        </form>
      ) : note?.text?.trim() ? (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="w-full text-left mt-0.5 group"
        >
          <p
            className={`${
              handwritingFont
                ? size === 'expanded'
                  ? 'font-hand text-2xl leading-snug'
                  : size === 'compact'
                  ? 'font-hand text-lg leading-tight'
                  : 'font-hand text-xl leading-snug'
                : size === 'expanded'
                ? 'text-sm font-medium leading-relaxed'
                : 'text-xs font-medium leading-snug'
            } text-[#2D2926] break-words`}
          >
            {note.text}
          </p>
          <p className="text-[10px] text-[#7C726A]/80 mt-1">
            Synced to phone widget &amp; partner notifications · Tap to edit
          </p>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="w-full text-left py-1.5 text-xs text-[#7C726A] hover:text-[#2D2926] transition"
        >
          Tap to write a note that pops up on your partner&apos;s notification &amp; phone widget...
        </button>
      )}
    </section>
  );
});