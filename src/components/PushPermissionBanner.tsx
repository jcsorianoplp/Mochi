'use client';

import { useState } from 'react';
import { Bell, Share, X } from 'lucide-react';
import type { PushCapabilityState } from '@/lib/notifications';

interface PushPermissionBannerProps {
  demoMode: boolean;
  pushEnabled: boolean;
  pushBusy: boolean;
  capability: PushCapabilityState;
  hasSubscribedDevice?: boolean;
  onEnablePush: () => Promise<void>;
  onOpenChromePushSetup?: () => Promise<void>;
}

export function PushPermissionBanner({
  demoMode,
  pushEnabled,
  pushBusy,
  capability,
  hasSubscribedDevice = false,
  onEnablePush,
  onOpenChromePushSetup,
}: PushPermissionBannerProps) {
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return sessionStorage.getItem('mochi_push_banner_dismissed') === '1';
  });

  const isAlreadyActive =
    pushEnabled || (capability === 'native-android-legacy' && hasSubscribedDevice);

  if (
    demoMode ||
    isAlreadyActive ||
    dismissed ||
    capability === 'unsupported' ||
    capability === 'missing-vapid' ||
    capability === 'denied'
  ) {
    return null;
  }

  function handleDismiss() {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('mochi_push_banner_dismissed', '1');
    }
    setDismissed(true);
  }

  return (
    <div className="bg-[#FFFDF9] border border-[#A7D7C5] rounded-2xl px-3 py-2 flex items-center justify-between gap-2 text-xs shadow-2xs shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-7 h-7 rounded-xl bg-[#F0FAF5] border border-[#A7D7C5] flex items-center justify-center shrink-0">
          <Bell className="w-3.5 h-3.5 text-[#2F6F54]" />
        </span>

        {capability === 'ios-needs-homescreen' ? (
          <p className="text-[11px] text-[#2D2926] leading-tight">
            For <strong>iPhone lock-screen alerts</strong>: tap{' '}
            <Share className="w-3 h-3 inline mx-0.5" /> →{' '}
            <strong>Add to Home Screen</strong>, then open Mochi from its icon.
          </p>
        ) : capability === 'native-android-legacy' ? (
          <p className="text-[11px] text-[#2D2926] leading-tight">
            Link <strong>24/7 lock-screen push</strong> in Chrome so Mochi buzzes even when closed.
          </p>
        ) : (
          <p className="text-[11px] text-[#2D2926] leading-tight">
            Turn on <strong>real phone alerts</strong> so pings &amp; doodles buzz your lock screen.
          </p>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {(capability === 'ready' || capability === 'native-android') && (
          <button
            type="button"
            disabled={pushBusy}
            onClick={onEnablePush}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-[11px] font-semibold active:scale-95 transition disabled:opacity-50"
          >
            {pushBusy ? '...' : 'Turn On'}
          </button>
        )}
        {capability === 'native-android-legacy' && onOpenChromePushSetup && (
          <button
            type="button"
            onClick={() => void onOpenChromePushSetup()}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-[11px] font-semibold active:scale-95 transition"
          >
            Set Up
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss notification prompt"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[#7C726A] hover:text-[#2D2926]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}