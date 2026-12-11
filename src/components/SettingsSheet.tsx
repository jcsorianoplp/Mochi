'use client';

import { useState } from 'react';
import { Bell, BellOff, Check, Copy, LogOut, Send, X } from 'lucide-react';
import type { Room, RoomMember } from '@/types/mochi';

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  room: Room;
  me: RoomMember;
  demoMode?: boolean;
  pushEnabled: boolean;
  pushBusy: boolean;
  onTogglePush: () => Promise<void>;
  onSendTestPush: () => Promise<void>;
  onUpdateProfile: (displayName: string, avatarEmoji: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

const AVATARS = ['🍡', '🍓', '🍵', '🍑', '🐻', '🐰', '☁️', '🌸'];

export function SettingsSheet({
  open,
  onClose,
  room,
  me,
  demoMode = false,
  pushEnabled,
  pushBusy,
  onTogglePush,
  onSendTestPush,
  onUpdateProfile,
  onSignOut,
}: SettingsSheetProps) {
  const [name, setName] = useState(me.display_name);
  const [avatar, setAvatar] = useState(me.avatar_emoji);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testSent, setTestSent] = useState(false);

  if (!open) return null;

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(room.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onUpdateProfile(name.trim(), avatar);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleTestPush() {
    await onSendTestPush();
    setTestSent(true);
    setTimeout(() => setTestSent(false), 2000);
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#2D2926]/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md bg-[#FAF7F2] border border-[#EAE2D6] rounded-t-3xl sm:rounded-3xl p-4 shadow-2xl max-h-[85dvh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#2D2926]">Mochi Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="p-2 rounded-full bg-[#FFFDF9] border border-[#EAE2D6] text-[#7C726A]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Invite code */}
        <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#7C726A]">
              Private Space Invite Code
            </p>
            <p className="text-base font-mono font-bold tracking-widest text-[#2D2926]">
              {room.invite_code}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#4D8B6F]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        {/* Push notifications */}
        <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#2D2926]">Lock-Screen Ping Notifications</p>
              <p className="text-[11px] text-[#7C726A]">
                {demoMode
                  ? 'Sign in to enable live Web Push on your phones.'
                  : 'Triggers gentle haptic vibrations on Android & Home Screen alerts on iOS.'}
              </p>
            </div>
            <button
              type="button"
              disabled={demoMode || pushBusy}
              onClick={onTogglePush}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 transition disabled:opacity-50 ${
                pushEnabled
                  ? 'bg-[#F0FAF5] text-[#2F6F54] border border-[#A7D7C5]'
                  : 'bg-[#2D2926] text-white'
              }`}
            >
              {pushEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              {pushBusy ? '...' : pushEnabled ? 'Enabled' : 'Enable'}
            </button>
          </div>

          {pushEnabled && !demoMode && (
            <button
              type="button"
              onClick={handleTestPush}
              className="w-full py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926] flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5 text-[#E46E7D]" />
              {testSent ? 'Test Ping Sent!' : 'Send Test Notification to This Device'}
            </button>
          )}
        </div>

        {/* Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3 space-y-3"
        >
          <p className="text-xs font-bold text-[#2D2926]">Your Mochi Profile</p>
          <input
            type="text"
            maxLength={24}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
          />
          <div className="grid grid-cols-8 gap-1.5">
            {AVATARS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setAvatar(em)}
                className={`h-9 rounded-xl text-lg flex items-center justify-center border ${
                  avatar === em
                    ? 'bg-[#FFF0F2] border-[#E46E7D]'
                    : 'bg-[#FAF7F2] border-[#EAE2D6]'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="w-full py-2 rounded-xl bg-[#2D2926] text-white text-xs font-semibold disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full py-2.5 rounded-2xl bg-[#FFFDF9] border border-[#EAE2D6] text-xs font-semibold text-[#C74B5B] flex items-center justify-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          {demoMode ? 'Exit Demo Mode' : 'Sign Out'}
        </button>
      </div>
    </div>
  );
}
