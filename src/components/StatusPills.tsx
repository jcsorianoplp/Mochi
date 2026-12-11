'use client';

import { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { StatusPreset } from '@/types/mochi';

interface StatusPillsProps {
  presets: StatusPreset[];
  activeEmoji: string;
  activeLabel: string;
  accentColor: string;
  onSelectPreset: (preset: StatusPreset) => void;
  onAddPreset: (emoji: string, label: string) => Promise<void>;
  onDeletePreset: (id: string) => Promise<void>;
}

const QUICK_EMOJIS = ['🏠', '📚', '🍜', '🫂', '💭', '🎧', '😴', '✨', '☕', '🚶', '💻', '🧸'];

export function StatusPills({
  presets,
  activeEmoji,
  activeLabel,
  accentColor,
  onSelectPreset,
  onAddPreset,
  onDeletePreset,
}: StatusPillsProps) {
  const [editing, setEditing] = useState(false);
  const [newEmoji, setNewEmoji] = useState('☕');
  const [newLabel, setNewLabel] = useState('');
  const [saving, setSaving] = useState(false);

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
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 shrink-0">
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
                  : undefined
              }
              className={`shrink-0 px-3 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-1.5 transition active:scale-95 ${
                isActive
                  ? 'text-[#2D2926] shadow-2xs'
                  : 'bg-[#FFFDF9] border-[#EAE2D6] text-[#2D2926] hover:border-[#F4A5AE]'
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
          className="shrink-0 px-2.5 py-1.5 rounded-full border border-dashed border-[#D3C8B8] bg-[#FAF7F2] text-[11px] font-semibold text-[#7C726A] flex items-center gap-1 hover:text-[#2D2926]"
        >
          <Pencil className="w-3 h-3" />
          Edit
        </button>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-[#2D2926]/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md bg-[#FFFDF9] border border-[#EAE2D6] rounded-3xl p-4 shadow-xl max-h-[80dvh] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-[#2D2926]">Customize Your Status Pills</h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="p-1.5 rounded-full bg-[#FAF7F2] text-[#7C726A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-2.5 mb-3 pb-3 border-b border-[#EAE2D6]">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setNewEmoji(em)}
                    className={`w-8 h-8 rounded-xl shrink-0 border flex items-center justify-center text-base ${
                      newEmoji === em
                        ? 'bg-[#FFF0F2] border-[#E46E7D]'
                        : 'bg-[#FAF7F2] border-[#EAE2D6]'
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
                  className="flex-1 px-3 py-2 text-xs rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
                />
                <button
                  type="submit"
                  disabled={saving || !newLabel.trim()}
                  className="px-3.5 py-2 rounded-xl bg-[#2D2926] text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </form>

            <div className="overflow-y-auto space-y-1.5 pr-1">
              {presets.map((preset) => (
                <div
                  key={preset.id}
                  className="flex items-center justify-between px-3 py-2 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]"
                >
                  <span className="text-xs font-semibold text-[#2D2926]">
                    {preset.emoji} {preset.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeletePreset(preset.id)}
                    aria-label={`Delete ${preset.label}`}
                    className="p-1 text-[#7C726A] hover:text-[#C74B5B]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
