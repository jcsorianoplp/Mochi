'use client';

import { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { useAdaptiveViewport } from '@/components/AdaptiveViewportProvider';
import { isMochiNativeAndroidApp } from '@/lib/native-android';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallGuideBanner() {
  const { metrics } = useAdaptiveViewport();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return sessionStorage.getItem('mochi_install_banner_dismissed') === '1';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (dismissed || metrics.displayMode === 'standalone' || isMochiNativeAndroidApp()) return null;

  const showAndroidInstall = Boolean(deferredPrompt);
  const showIosTip = metrics.platform === 'ios' && !showAndroidInstall;

  if (!showAndroidInstall && !showIosTip) return null;

  function handleDismiss() {
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('mochi_install_banner_dismissed', '1');
    }
    setDismissed(true);
  }

  async function handleAndroidInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    try {
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } catch {
      // Ignore
    }
  }

  return (
    <div className="bg-[#FFFDF9] border border-[#F4A5AE] rounded-2xl px-3 py-2 flex items-center justify-between gap-2 text-xs shadow-2xs shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <Smartphone className="w-4 h-4 text-[#E46E7D] shrink-0" />
        {showAndroidInstall ? (
          <p className="text-[11px] text-[#2D2926] leading-tight">
            Install <strong>Mochi</strong> on your Home Screen for full-screen fit, quick shortcuts &amp; lock-screen pings.
          </p>
        ) : (
          <p className="text-[11px] text-[#2D2926] leading-tight">
            On iPhone/iPad: tap <Share className="w-3 h-3 inline mx-0.5" /> then{' '}
            <strong>Add to Home Screen</strong> for full-screen &amp; push alerts!
          </p>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {showAndroidInstall && (
          <button
            type="button"
            onClick={handleAndroidInstall}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition"
          >
            <Download className="w-3 h-3" />
            Install
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install tip"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[#7C726A] hover:text-[#2D2926]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}