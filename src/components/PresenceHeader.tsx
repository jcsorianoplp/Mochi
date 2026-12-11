'use client';

import { useState } from 'react';
import { Archive, Check, Copy, Heart, Settings } from 'lucide-react';
import { formatRelativeTime } from '@/lib/time';
import type { RoomMember } from '@/types/mochi';

interface PresenceHeaderProps {
  me: RoomMember;
  partner: RoomMember | null;
  inviteCode: string;
  pingCooldownSec: number;
  pingAnimating: boolean;
  onSendPing: () => void;
  onOpenArchive: () => void;
  onOpenSettings: () => void;
  archiveCount: number;
}

export function PresenceHeader({
  me,
  partner,
  inviteCode,
  pingCooldownSec,
  pingAnimating,
  onSendPing,
  onOpenArchive,
  onOpenSettings,
  archiveCount,
}: PresenceHeaderProps) {
  const [copiedCode, setCopiedCode] = useState(false);

  async function handleCopyInvite() {
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard may be blocked in insecure contexts.
    }
  }

  return (
    <header className="flex items-stretch gap-2 w-full shrink-0">
      {/* Left: Partner status or invite code */}
      <div className="flex-1 min-w-0 bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl px-2.5 py-2 flex items-center gap-2 shadow-2xs">
        {partner ? (
          <>
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0 border border-[#EAE2D6]"
              style={{ backgroundColor: `${partner.accent_color}26` }}
            >
              {partner.avatar_emoji}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold text-[#2D2926] truncate">
                  {partner.display_name}
                </span>
                <span className="text-[10px] text-[#7C726A] shrink-0">
                  · {formatRelativeTime(partner.status_updated_at)}
                </span>
              </div>
              <p className="text-xs text-[#2D2926] truncate mt-0.5">
                <span className="mr-1">{partner.status_emoji}</span>
                <span className="font-medium">{partner.status_label}</span>
              </p>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={handleCopyInvite}
            className="w-full flex items-center justify-between gap-1.5 text-left"
          >
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#7C726A]">
                Invite Partner
              </p>
              <p className="text-xs font-mono font-bold text-[#2D2926] tracking-wider">
                {inviteCode}
              </p>
            </div>
            <span className="p-1.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#7C726A] shrink-0">
              {copiedCode ? <Check className="w-3.5 h-3.5 text-[#4D8B6F]" /> : <Copy className="w-3.5 h-3.5" />}
            </span>
          </button>
        )}
      </div>

      {/* Center: Big tactile Thinking of You Nudge */}
      <button
        type="button"
        onClick={onSendPing}
        disabled={pingCooldownSec > 0}
        aria-label="Send Thinking of You Ping"
        className="relative shrink-0 px-3.5 rounded-2xl bg-[#2D2926] text-[#FAF7F2] flex flex-col items-center justify-center gap-0.5 shadow-sm active:scale-95 transition disabled:opacity-75"
      >
        {pingAnimating && (
          <span className="absolute inset-0 rounded-2xl border-2 border-[#F4A5AE] animate-mochi-ripple pointer-events-none" />
        )}
        <Heart
          className={`w-4 h-4 ${
            pingAnimating ? 'fill-[#F4A5AE] text-[#F4A5AE] scale-110' : 'fill-[#F4A5AE] text-[#F4A5AE]'
          } transition-transform`}
        />
        <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
          {pingCooldownSec > 0 ? `${pingCooldownSec}s` : 'Send Ping'}
        </span>
      </button>

      {/* Right: Your status + quick actions */}
      <div className="flex-1 min-w-0 bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl px-2.5 py-2 flex items-center justify-between gap-1.5 shadow-2xs">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="text-sm leading-none">{me.avatar_emoji}</span>
            <span className="text-xs font-bold text-[#2D2926] truncate">You</span>
          </div>
          <p className="text-[11px] text-[#7C726A] truncate mt-0.5">
            {me.status_emoji} {me.status_label}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenArchive}
            aria-label="Open Fridge Archive and Journal"
            className="relative p-1.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#2D2926] hover:border-[#F4A5AE] transition"
          >
            <Archive className="w-3.5 h-3.5" />
            {archiveCount > 0 && (
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#E46E7D]" />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            className="p-1.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#2D2926] hover:border-[#F4A5AE] transition"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
