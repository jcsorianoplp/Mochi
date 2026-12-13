'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles, Users, ArrowRight } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const AVATARS = ['🍡', '🍓', '🍵', '🍑', '🐻', '🐰', '☁️', '🌸'];
const ACCENTS = [
  { name: 'Strawberry', value: '#F4A5AE' },
  { name: 'Matcha', value: '#A7D7C5' },
  { name: 'Butter', value: '#F6D37B' },
  { name: 'Lavender', value: '#C6B7E8' },
  { name: 'Sky', value: '#A6CEE3' },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [displayName, setDisplayName] = useState('');
  const [avatarEmoji, setAvatarEmoji] = useState('🍡');
  const [accentColor, setAccentColor] = useState('#F4A5AE');
  const [inviteCode, setInviteCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = createClient();
      const timezone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Manila';

      if (tab === 'create') {
        const { error: rpcError } = await supabase.rpc('create_mochi_room', {
          p_display_name: displayName.trim(),
          p_avatar_emoji: avatarEmoji,
          p_accent_color: accentColor,
          p_timezone: timezone,
        });
        if (rpcError) throw rpcError;
      } else {
        const { error: rpcError } = await supabase.rpc('join_mochi_room', {
          p_invite_code: inviteCode.trim().toUpperCase(),
          p_display_name: displayName.trim(),
          p_avatar_emoji: avatarEmoji,
          p_accent_color: accentColor,
        });
        if (rpcError) throw rpcError;
      }

      router.push('/');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not set up Mochi space');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-[var(--app-vh)] bg-[var(--mochi-bg)] flex flex-col items-center justify-center safe-area-page py-8">
      <div className="w-full max-w-sm bg-[#FFFDF9] border border-[#EAE2D6] rounded-3xl p-5 shadow-[0_12px_30px_-14px_rgba(45,41,38,0.14)]">
        <div className="text-center mb-5">
          <div className="text-3xl mb-1">{avatarEmoji}</div>
          <h1 className="text-xl font-bold text-[#2D2926]">Set Up Your Mochi Space</h1>
          <p className="text-xs text-[#7C726A] mt-1">
            Private for just two people—locked by invite code.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#F3ECE2] mb-4">
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setError(null);
            }}
            className={`min-h-[38px] py-2 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition ${
              tab === 'create' ? 'bg-[#FFFDF9] text-[#2D2926] shadow-xs' : 'text-[#7C726A]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Create Space
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('join');
              setError(null);
            }}
            className={`min-h-[38px] py-2 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition ${
              tab === 'join' ? 'bg-[#FFFDF9] text-[#2D2926] shadow-xs' : 'text-[#7C726A]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Join with Code
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#7C726A] mb-1.5">
              Your Name / Nickname
            </label>
            <input
              type="text"
              required
              maxLength={24}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Bunny or Carl"
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#7C726A] mb-1.5">
              Pick Your Mochi Icon
            </label>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
              {AVATARS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setAvatarEmoji(emoji)}
                  className={`h-10 rounded-xl text-lg flex items-center justify-center border transition ${
                    avatarEmoji === emoji
                      ? 'bg-[#FFF0F2] border-[#E46E7D] scale-105'
                      : 'bg-[#FAF7F2] border-[#EAE2D6]'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#7C726A] mb-1.5">
              Your Accent Color
            </label>
            <div className="flex items-center gap-2.5">
              {ACCENTS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setAccentColor(c.value)}
                  aria-label={c.name}
                  className={`w-9 h-9 rounded-full border-2 transition ${
                    accentColor === c.value ? 'border-[#2D2926] scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
          </div>

          {tab === 'join' && (
            <div>
              <label className="block text-xs font-semibold text-[#7C726A] mb-1.5">
                6-Character Invite Code
              </label>
              <input
                type="text"
                required
                maxLength={8}
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="e.g. MOCH26"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm font-mono tracking-widest uppercase rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] focus:outline-none focus:border-[#A7D7C5]"
              />
            </div>
          )}

          {error && (
            <p className="text-xs text-[#C74B5B] bg-[#FFF0F2] border border-[#F8CFD5] rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[46px] py-3 rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.99] transition disabled:opacity-60"
          >
            {loading
              ? 'Preparing your board...'
              : tab === 'create'
              ? 'Create Our Space'
              : 'Join Space'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </main>
  );
}