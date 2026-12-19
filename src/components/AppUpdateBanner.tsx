'use client';

import { useState } from 'react';
import { Download, RefreshCw, ShieldAlert, X } from 'lucide-react';
import type { LatestAppRelease } from '@/lib/app-updater';

interface AppUpdateBannerProps {
  release: LatestAppRelease | null;
  downloading: boolean;
  progressPercent: number;
  needsPermission: boolean;
  errorMessage: string | null;
  onStartUpdate: () => Promise<void>;
  onOpenInstallSettings: () => Promise<void>;
  onDismiss: () => void;
}

export function AppUpdateBanner({
  release,
  downloading,
  progressPercent,
  needsPermission,
  errorMessage,
  onStartUpdate,
  onOpenInstallSettings,
  onDismiss,
}: AppUpdateBannerProps) {
  const [busySettings, setBusySettings] = useState(false);

  if (!release || !release.available) return null;

  async function handleOpenSettings() {
    setBusySettings(true);
    try {
      await onOpenInstallSettings();
    } finally {
      setBusySettings(false);
    }
  }

  return (
    <div className="bg-[#FFFDF9] border border-[#E46E7D] rounded-2xl px-3 py-2.5 flex flex-col gap-2 text-xs shadow-xs shrink-0">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[#FFF0F2] border border-[#F8CFD5] flex items-center justify-center shrink-0 mt-0.5">
            {needsPermission ? (
              <ShieldAlert className="w-4 h-4 text-[#C74B5B]" />
            ) : (
              <Download className="w-4 h-4 text-[#E46E7D]" />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#2D2926]">
              Mochi Update Ready (v{release.versionName || release.versionCode})
            </p>
            <p className="text-[11px] text-[#7C726A] leading-snug">
              {needsPermission
                ? 'Allow "Install unknown apps" for Mochi once, then return and tap Install.'
                : release.releaseNotes || 'Tap to download and install the newest Android version.'}
            </p>
          </div>
        </div>

        {!downloading && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss update banner"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-[#7C726A] hover:text-[#2D2926] shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {downloading && (
        <div className="space-y-1">
          <div className="w-full h-2 rounded-full bg-[#F3ECE2] overflow-hidden">
            <div
              className={`h-full bg-[#E46E7D] transition-all duration-150 ${
                progressPercent > 0 ? '' : 'animate-pulse w-1/2'
              }`}
              style={
                progressPercent > 0
                  ? { width: `${Math.max(6, Math.min(100, progressPercent))}%` }
                  : undefined
              }
            />
          </div>
          <p className="text-[10px] font-semibold text-[#7C726A]">
            Downloading Mochi APK...{' '}
            {progressPercent > 0 ? `${progressPercent}%` : 'downloading...'}
          </p>
        </div>
      )}

      {errorMessage && (
        <p className="text-[11px] text-[#C74B5B] bg-[#FFF0F2] border border-[#F8CFD5] rounded-xl px-2.5 py-1.5">
          {errorMessage}
        </p>
      )}

      {!downloading && (
        <div className="flex items-center gap-2">
          {needsPermission ? (
            <>
              <button
                type="button"
                disabled={busySettings}
                onClick={handleOpenSettings}
                className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold"
              >
                {busySettings ? 'Opening...' : 'Allow Install Permission'}
              </button>
              <button
                type="button"
                onClick={onStartUpdate}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926]"
              >
                Retry Install
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onStartUpdate}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.99] transition"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#F4A5AE]" />
              Download &amp; Install Update
            </button>
          )}
        </div>
      )}

      {!downloading && (
        <p className="text-[10px] text-[#7C726A] leading-snug">
          If Android says &quot;App not installed&quot;, uninstall the older test APK once and install the new release.
        </p>
      )}
    </div>
  );
}