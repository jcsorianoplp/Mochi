'use client';

import { memo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { AdaptiveSheet } from '@/components/AdaptiveSheet';
import { WIDGET_SURFACE_META } from '@/lib/widgets';
import type { StatusPreset, WidgetSize, WidgetSurface } from '@/types/mochi';

interface StatusPillsProps {
  presets: StatusPreset[];
  activeEmoji: string;
  activeLabel: string;
  accentColor: string;
  onSelectPreset: (preset: StatusPreset) => void;
  onAddPreset: (emoji: string, label: string) => Promise<void>;
  onDeletePreset: (id: string) => Promise<void>;
  size?: WidgetSize;
  surface?: WidgetSurface;
  wrapLayout?: boolean;
}

const QUICK_EMOJIS = ['🏠', '📚', '🍜', '🫂', '💭', '🎧', '😴', '✨', '☕', '🚶', '💻', '🧸'];

export const StatusPills = memo(function StatusPills({
  presets,
  activeEmoji,
  activeLabel,
  accentColor,
  onSelectPreset,
  onAddPreset,
  onDeletePreset,
  size = 'standard',
  surface = 'default',
  wrapLayout = false,
}: StatusPillsProps) {
  const [editing, setEditing] = useState(false);
  const [newEmoji, setNewEmoji] = useState('☕');
  const [newLabel, setNewLabel] = useState('');
  const [saving, setSaving] = useState(false);

  const surfaceMeta = WIDGET_SURFACE_META[surface] || WIDGET_SURFACE_META.default;
  const pillPadding =
    size === 'compact'
      ? 'px-2.5 py-1.5 text-[11px] min-h-[34px]'
      : size === 'expanded'
      ? 'px-3.5 py-2 text-xs min-h-[42px]'
      : 'px-3 py-1.5 text-xs min-h-[38px]';

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setSaving(true);
    try {
      await onAddPreset(newEmoji.trim() || '✨', newLabel.trim());
      setNewLabel('');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div
        className={`widget-contain flex items-center gap-1.5 py-0.5 shrink-0 ${
          wrapLayout ? 'flex-wrap' : 'overflow-x-auto no-scrollbar'
        }`}
      >
        {presets.map((preset) => {
          const isActive =
            preset.emoji === activeEmoji && preset.label === activeLabel;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset)}
              style={
                isActive
                  ? {
                      backgroundColor: `${accentColor}40`,
                      borderColor: accentColor,
                    }
                  : {
                      backgroundColor: surfaceMeta.bg,
                      borderColor: surfaceMeta.border,
                    }
              }
              className={`shrink-0 rounded-full border font-semibold flex items-center gap-1.5 transition-transform active:scale-95 ${pillPadding} ${
                isActive
                  ? 'text-[#2D2926] shadow-2xs'
                  : 'text-[#2D2926] hover:border-[#F4A5AE]'
              }`}
            >
              <span>{preset.emoji}</span>
              <span>{preset.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setEditing(true)}
          className={`shrink-0 rounded-full border border-dashed border-[#D3C8B8] bg-[#FAF7F2] font-semibold text-[#7C726A] flex items-center gap-1 hover:text-[#2D2926] active:scale-95 transition-transform ${pillPadding}`}
        >
          <Pencil className="w-3 h-3" />
          Edit
        </button>
      </div>

      <AdaptiveSheet
        open={editing}
        onClose={() => setEditing(false)}
        title="Customize Your Status Pills"
      >
        <div className="p-4 space-y-3">
          <form onSubmit={handleCreate} className="space-y-2.5 pb-3 border-b border-[#EAE2D6]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setNewEmoji(em)}
                  className={`w-10 h-10 rounded-xl shrink-0 border flex items-center justify-center text-base ${
                    newEmoji === em
                      ? 'bg-[#FFF0F2] border-[#E46E7D]'
                      : 'bg-[#FFFDF9] border-[#EAE2D6]'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={24}
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="New status (e.g. Omw to you)"
                className="flex-1 min-h-[42px] px-3 py-2 text-xs rounded-xl bg-[#FFFDF9] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
              />
              <button
                type="submit"
                disabled={saving || !newLabel.trim()}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2D2926] text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
          </form>

          <div className="space-y-1.5">
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="flex items-center justify-between px-3 py-2 rounded-2xl bg-[#FFFDF9] border border-[#EAE2D6]"
              >
                <span className="text-xs font-semibold text-[#2D2926]">
                  {preset.emoji} {preset.label}
                </span>
                <button
                  type="button"
                  onClick={() => onDeletePreset(preset.id)}
                  aria-label={`Delete ${preset.label}`}
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-[#7C726A] hover:text-[#C74B5B]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </AdaptiveSheet>
    </>
  );
});