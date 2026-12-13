'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, RefreshCw, Smartphone, Trash2 } from 'lucide-react';
import { BOARD_THEME_META, DEFAULT_WIDGET_CARD_CONFIG } from '@/lib/widgets';
import type { BoardTheme, WidgetCardConfig } from '@/types/mochi';

interface HomeScreenWidgetGuideProps {
  demoMode?: boolean;
}

export function HomeScreenWidgetGuide({ demoMode = false }: HomeScreenWidgetGuideProps) {
  const [config, setConfig] = useState<WidgetCardConfig>(DEFAULT_WIDGET_CARD_CONFIG);
  const [hasToken, setHasToken] = useState(false);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [bridgeReady, setBridgeReady] = useState(true);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewTick, setPreviewTick] = useState(0);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (demoMode) return;
    let active = true;
    fetch('/api/widget/token')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setHasToken(Boolean(data.hasToken));
        if (data.config) setConfig(data.config);
        setBridgeReady(data.bridgeReady !== false);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [demoMode]);

  const queryStr = new URLSearchParams({
    size: config.size,
    theme: config.theme,
    show: config.show,
    ...(demoMode ? { demo: '1' } : {}),
    v: String(previewTick),
  }).toString();

  const previewUrl = `/api/widget/card?${queryStr}`;
  const tokenPlaceholder = freshToken || 'YOUR_MOCHI_WIDGET_TOKEN';
  const liveCardUrl = `${origin || 'https://your-mochi-url.vercel.app'}/api/widget/card?token=${tokenPlaceholder}&size=${config.size}&theme=${config.theme}&show=${config.show}`;
  const liveFeedUrl = `${origin || 'https://your-mochi-url.vercel.app'}/api/widget/feed?token=${tokenPlaceholder}`;

  const iosScriptableCode = `// Mochi Live Home-Screen Widget (iOS Scriptable)
const url = "${liveCardUrl}";
const req = new Request(url);
const img = await req.loadImage();
const w = new ListWidget();
w.setPadding(0, 0, 0, 0);
w.url = "${origin || 'https://your-mochi-url.vercel.app'}";
const imageEl = w.addImage(img);
imageEl.imageSize = new Size(${config.size === 'small' ? '155, 155' : '320, 155'});
imageEl.cornerRadius = 20;
Script.setWidget(w);
Script.complete();`;

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Clipboard blocked
    }
  }

  async function handleGenerateToken(rotate: boolean) {
    if (demoMode) return;
    setBusy(true);
    try {
      const res = await fetch('/api/widget/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config, rotate }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setHasToken(true);
        if (data.token) setFreshToken(data.token);
        setPreviewTick((t) => t + 1);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeToken() {
    if (demoMode) return;
    setBusy(true);
    try {
      const res = await fetch('/api/widget/token', { method: 'DELETE' });
      if (res.ok) {
        setHasToken(false);
        setFreshToken(null);
      }
    } finally {
      setBusy(false);
    }
  }

  function updateConfig(patch: Partial<WidgetCardConfig>) {
    setConfig((prev) => ({ ...prev, ...patch }));
    setPreviewTick((t) => t + 1);
  }

  return (
    <div className="space-y-4">
      <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-[#2D2926]">Live Home-Screen Card Preview</p>
            <p className="text-[11px] text-[#7C726A]">
              Customize how your phone widget card looks on iOS (Scriptable / Widgy) or Android (KWGT / Photo Widget).
            </p>
          </div>
          <Smartphone className="w-4 h-4 text-[#E46E7D] shrink-0" />
        </div>

        {/* Live rendered next/og preview */}
        <div className="rounded-2xl overflow-hidden border border-[#EAE2D6] bg-[#FAF7F2] flex items-center justify-center p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt="Live Mochi home-screen widget preview"
            className={`rounded-2xl shadow-sm border border-[#EAE2D6] ${
              config.size === 'small' ? 'w-44 h-44 object-contain' : 'w-full max-w-sm aspect-[760/360] object-contain'
            }`}
          />
        </div>

        {/* Card size */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-[#7C726A]">Widget Size</p>
          <div className="grid grid-cols-2 gap-1.5">
            {(['small', 'medium'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => updateConfig({ size: sz })}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold capitalize transition ${
                  config.size === sz
                    ? 'bg-[#2D2926] text-[#FAF7F2] border-[#2D2926]'
                    : 'bg-[#FAF7F2] text-[#2D2926] border-[#EAE2D6]'
                }`}
              >
                {sz === 'small' ? 'Small (2×2 Square)' : 'Medium (4×2 Wide)'}
              </button>
            ))}
          </div>
        </div>

        {/* Content mode */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-[#7C726A]">What to Display</p>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ['combo', 'Combo (Status + Note)'],
                ['status', 'Partner Status'],
                ['note', 'Pinned Mini-Note'],
                ['prompt', "Today's Question"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => updateConfig({ show: value })}
                className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-xs font-semibold transition ${
                  config.show === value
                    ? 'bg-[#2D2926] text-[#FAF7F2] border-[#2D2926]'
                    : 'bg-[#FAF7F2] text-[#2D2926] border-[#EAE2D6]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Card theme */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-[#7C726A]">Card Theme</p>
          <div className="grid grid-cols-4 gap-1.5">
            {(Object.keys(BOARD_THEME_META) as BoardTheme[]).map((themeKey) => {
              const meta = BOARD_THEME_META[themeKey];
              return (
                <button
                  key={themeKey}
                  type="button"
                  onClick={() => updateConfig({ theme: themeKey })}
                  className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-[11px] font-semibold flex flex-col items-center justify-center gap-1 transition ${
                    config.theme === themeKey
                      ? 'border-[#2D2926] bg-[#FAF7F2] ring-1 ring-[#2D2926]'
                      : 'border-[#EAE2D6] bg-[#FFFDF9]'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full border border-[#2D2926]/20"
                    style={{ backgroundColor: meta.swatch }}
                  />
                  <span className="truncate max-w-full">{meta.label.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Private Widget Token controls */}
      <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-3 space-y-2.5">
        <div>
          <p className="text-xs font-bold text-[#2D2926] flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-[#E46E7D]" />
            Private Widget Token
          </p>
          <p className="text-[11px] text-[#7C726A]">
            {demoMode
              ? 'Sign in to generate a private revocable widget link for your phone.'
              : hasToken
              ? 'Active token linked. Save card defaults, rotate, or revoke anytime.'
              : 'Generate a secure token so iOS Scriptable or Android KWGT can load your live Mochi card.'}
          </p>
        </div>

        {!bridgeReady && !demoMode && (
          <p className="text-[11px] text-[#8B6415] bg-[#FFF8D6] border border-[#F2DC96] rounded-xl px-2.5 py-2">
            Note: External token URLs require <code>SUPABASE_SERVICE_ROLE_KEY</code> (already configured on Vercel production).
          </p>
        )}

        {!demoMode && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleGenerateToken(true)}
              className="min-h-[40px] flex-1 px-3 py-2 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              {hasToken ? 'Rotate & Reveal Token' : 'Generate Widget Token'}
            </button>

            {hasToken && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleGenerateToken(false)}
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926]"
                >
                  Save Defaults
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRevokeToken}
                  aria-label="Revoke widget token"
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-[#FFF0F2] border border-[#F8CFD5] text-xs font-semibold text-[#C74B5B] flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Revoke
                </button>
              </>
            )}
          </div>
        )}

        {freshToken && (
          <div className="rounded-xl bg-[#F0FAF5] border border-[#A7D7C5] p-2.5 text-[11px] text-[#2F6F54] space-y-1">
            <p className="font-bold">New token ready — copy your iOS script or Android URL below!</p>
            <p className="opacity-85">For security, the raw token is only shown right after creation.</p>
          </div>
        )}

        <div className="space-y-2 pt-1">
          <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#2D2926]">
                iPhone / iPad (Scriptable App)
              </span>
              <button
                type="button"
                onClick={() => copyText('ios', iosScriptableCode)}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#FFFDF9] border border-[#EAE2D6] text-[11px] font-semibold flex items-center gap-1"
              >
                {copiedId === 'ios' ? (
                  <Check className="w-3 h-3 text-[#4D8B6F]" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copiedId === 'ios' ? 'Copied' : 'Copy Script'}
              </button>
            </div>
            <p className="text-[11px] text-[#7C726A] leading-snug">
              Install free <strong>Scriptable</strong> from the App Store, paste this script, then add a Scriptable widget to your iPhone Home Screen.
            </p>
          </div>

          <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#2D2926]">
                Android (KWGT / Web Image Widget)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => copyText('android-img', liveCardUrl)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#FFFDF9] border border-[#EAE2D6] text-[11px] font-semibold flex items-center gap-1"
                >
                  {copiedId === 'android-img' ? (
                    <Check className="w-3 h-3 text-[#4D8B6F]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  PNG URL
                </button>
                <button
                  type="button"
                  onClick={() => copyText('android-json', liveFeedUrl)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#FFFDF9] border border-[#EAE2D6] text-[11px] font-semibold flex items-center gap-1"
                >
                  {copiedId === 'android-json' ? (
                    <Check className="w-3 h-3 text-[#4D8B6F]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  JSON
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#7C726A] leading-snug">
              Also works natively on Android: long-press the installed Mochi Home Screen icon for 1-tap <strong>Send Ping</strong>, <strong>Draw</strong>, and <strong>Mini-Note</strong> shortcuts!
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}