'use client';

import { useState } from 'react';
import { Archive, Check, Copy, Heart, LayoutGrid, Settings } from 'lucide-react';
import { formatRelativeTime } from '@/lib/time';
import { WIDGET_SURFACE_META } from '@/lib/widgets';
import { useAdaptiveViewport } from '@/components/AdaptiveViewportProvider';
import type { RoomMember, WidgetSize, WidgetSurface } from '@/types/mochi';

interface PresenceHeaderProps {
  me: RoomMember;
  partner: RoomMember | null;
  inviteCode: string;
  pingCooldownSec: number;
  pingAnimating: boolean;
  onSendPing: () => void;
  onOpenArchive: () => void;
  onOpenCustomize: () => void;
  onOpenSettings: () => void;
  archiveCount: number;
  size?: WidgetSize;
  surface?: WidgetSurface;
  showTimestamp?: boolean;
}

export function PresenceHeader({
  me,
  partner,
  inviteCode,
  pingCooldownSec,
  pingAnimating,
  onSendPing,
  onOpenArchive,
  onOpenCustomize,
  onOpenSettings,
  archiveCount,
  size = 'standard',
  surface = 'default',
  showTimestamp = true,
}: PresenceHeaderProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const { metrics } = useAdaptiveViewport();
  const isNarrow = metrics.widthClass === 'xs';
  const surfaceMeta = WIDGET_SURFACE_META[surface] || WIDGET_SURFACE_META.default;

  async function handleCopyInvite() {
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard may be blocked in insecure contexts.
    }
  }

  const cardPad =
    size === 'compact'
      ? 'px-2.5 py-1.5'
      : size === 'expanded'
      ? 'px-3.5 py-3'
      : 'px-2.5 py-2';

  const cardStyle = {
    backgroundColor: surfaceMeta.bg,
    borderColor: surfaceMeta.border,
  };

  const actionButtons = (
    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={onOpenArchive}
        aria-label="Open Fridge Archive and Journal"
        className="relative w-10 h-10 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#2D2926] hover:border-[#F4A5AE] flex items-center justify-center active:scale-95 transition"
      >
        <Archive className="w-4 h-4" />
        {archiveCount > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E46E7D]" />
        )}
      </button>
      <button
        type="button"
        onClick={onOpenCustomize}
        aria-label="Customize Widgets and Display"
        className="w-10 h-10 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#2D2926] hover:border-[#F4A5AE] flex items-center justify-center active:scale-95 transition"
      >
        <LayoutGrid className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onOpenSettings}
        aria-label="Open Settings"
        className="w-10 h-10 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#2D2926] hover:border-[#F4A5AE] flex items-center justify-center active:scale-95 transition"
      >
        <Settings className="w-4 h-4" />
      </button>
    </div>
  );

  const pingButton = (
    <button
      type="button"
      onClick={onSendPing}
      disabled={pingCooldownSec > 0}
      aria-label="Send Thinking of You Ping"
      className="relative shrink-0 min-h-[44px] px-3.5 rounded-2xl bg-[#2D2926] text-[#FAF7F2] flex flex-col items-center justify-center gap-0.5 shadow-sm active:scale-95 transition disabled:opacity-75"
    >
      {pingAnimating && (
        <span className="absolute inset-0 rounded-2xl border-2 border-[#F4A5AE] animate-mochi-ripple pointer-events-none" />
      )}
      <Heart
        className={`w-4 h-4 fill-[#F4A5AE] text-[#F4A5AE] ${
          pingAnimating ? 'scale-110' : ''
        } transition-transform`}
      />
      <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
        {pingCooldownSec > 0 ? `${pingCooldownSec}s` : 'Send Ping'}
      </span>
    </button>
  );

  // Ultra-narrow phones (<360px): stack cleanly into 2 uncramped rows
  if (isNarrow) {
    return (
      <header className="flex flex-col gap-1.5 w-full shrink-0">
        <div className="flex items-stretch gap-1.5 w-full">
          <div
            style={cardStyle}
            className={`flex-1 min-w-0 border rounded-2xl flex items-center gap-2 shadow-2xs ${cardPad}`}
          >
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
                    {showTimestamp && (
                      <span className="text-[10px] text-[#7C726A] shrink-0">
                        · {formatRelativeTime(partner.status_updated_at)}
                      </span>
                    )}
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
                <span className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#7C726A] flex items-center justify-center shrink-0">
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-[#4D8B6F]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>
            )}
          </div>
          {pingButton}
        </div>

        <div
          style={cardStyle}
          className={`w-full border rounded-2xl flex items-center justify-between gap-2 shadow-2xs ${cardPad}`}
        >
          <div className="min-w-0 flex items-center gap-1.5">
            <span className="text-sm leading-none shrink-0">{me.avatar_emoji}</span>
            <p className="text-xs text-[#2D2926] truncate">
              <span className="font-bold mr-1">You:</span>
              <span className="text-[#7C726A]">
                {me.status_emoji} {me.status_label}
              </span>
            </p>
          </div>
          {actionButtons}
        </div>
      </header>
    );
  }

  return (
    <header className="flex items-stretch gap-2 w-full shrink-0">
      {/* Left: Partner status or invite code */}
      <div
        style={cardStyle}
        className={`flex-1 min-w-0 border rounded-2xl flex items-center gap-2 shadow-2xs ${cardPad}`}
      >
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
                {showTimestamp && (
                  <span className="text-[10px] text-[#7C726A] shrink-0">
                    · {formatRelativeTime(partner.status_updated_at)}
                  </span>
                )}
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
            <span className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-[#7C726A] flex items-center justify-center shrink-0">
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-[#4D8B6F]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </span>
          </button>
        )}
      </div>

      {/* Center: Big tactile Thinking of You Nudge */}
      {pingButton}

      {/* Right: Your status + quick actions */}
      <div
        style={cardStyle}
        className={`flex-1 min-w-0 border rounded-2xl flex items-center justify-between gap-1.5 shadow-2xs ${cardPad}`}
      >
        <div className="min-w-0 flex-1 hidden min-[410px]:block">
          <div className="flex items-center gap-1">
            <span className="text-sm leading-none">{me.avatar_emoji}</span>
            <span className="text-xs font-bold text-[#2D2926] truncate">You</span>
          </div>
          <p className="text-[11px] text-[#7C726A] truncate mt-0.5">
            {me.status_emoji} {me.status_label}
          </p>
        </div>

        <div className="min-w-0 flex-1 min-[410px]:hidden flex items-center gap-1">
          <span className="text-base leading-none">{me.status_emoji}</span>
        </div>

        {actionButtons}
      </div>
    </header>
  );
}