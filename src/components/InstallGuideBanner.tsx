'use client';

import { useEffect, useState } from 'react';
import { Share, Smartphone, X } from 'lucide-react';

export function InstallGuideBanner() {
  const [showIosBanner, setShowIosBanner] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const ua = window.navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    const dismissed = sessionStorage.getItem('mochi_ios_banner_dismissed') === '1';
    if (isIos && !isStandalone && !dismissed) {
      setShowIosBanner(true);
    }
  }, []);

  if (!showIosBanner) return null;

  return (
    <div className="bg-[#FFFDF9] border border-[#F4A5AE] rounded-2xl px-3 py-2 flex items-center justify-between gap-2 text-xs shadow-2xs shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <Smartphone className="w-4 h-4 text-[#E46E7D] shrink-0" />
        <p className="text-[11px] text-[#2D2926] leading-tight">
          On iPhone: tap <Share className="w-3 h-3 inline mx-0.5" /> then{' '}
          <strong>Add to Home Screen</strong> for full-screen & push pings!
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          sessionStorage.setItem('mochi_ios_banner_dismissed', '1');
          setShowIosBanner(false);
        }}
        aria-label="Dismiss install tip"
        className="p-1 text-[#7C726A]"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
