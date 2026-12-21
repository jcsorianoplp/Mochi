'use client';

import { useEffect, useState } from 'react';
import { Gift, Heart, Sparkles, X } from 'lucide-react';
import { GIFT_THEME_META } from '@/lib/letters';
import type { AnniversaryLetter, LetterPhoto } from '@/types/mochi';

interface GiftLetterModalProps {
  letter: AnniversaryLetter | null;
  senderName: string;
  senderAvatar: string;
  startUnwrapped?: boolean;
  onMarkOpened: (letter: AnniversaryLetter) => void;
  onClose: () => void;
}

const CONFETTI_BURSTS = [
  { tx: '-110px', ty: '-120px', r: '-32deg', delay: '0ms', emoji: '💗' },
  { tx: '105px', ty: '-115px', r: '28deg', delay: '30ms', emoji: '✨' },
  { tx: '-75px', ty: '-155px', r: '-18deg', delay: '50ms', emoji: '🌸' },
  { tx: '75px', ty: '-150px', r: '22deg', delay: '20ms', emoji: '💗' },
  { tx: '-145px', ty: '-55px', r: '-45deg', delay: '60ms', emoji: '✨' },
  { tx: '140px', ty: '-60px', r: '40deg', delay: '40ms', emoji: '💕' },
  { tx: '-35px', ty: '-175px', r: '-10deg', delay: '10ms', emoji: '🎀' },
  { tx: '35px', ty: '-170px', r: '14deg', delay: '70ms', emoji: '✨' },
  { tx: '-125px', ty: '25px', r: '-35deg', delay: '80ms', emoji: '🍡' },
  { tx: '125px', ty: '20px', r: '35deg', delay: '55ms', emoji: '🍓' },
];

export function GiftLetterModal({
  letter,
  senderName,
  senderAvatar,
  startUnwrapped = false,
  onMarkOpened,
  onClose,
}: GiftLetterModalProps) {
  const [stage, setStage] = useState<'wrapped' | 'opening' | 'revealed'>(
    startUnwrapped ? 'revealed' : 'wrapped'
  );
  const [zoomPhoto, setZoomPhoto] = useState<LetterPhoto | null>(null);

  useEffect(() => {
    if (!letter) return;
    setStage(startUnwrapped ? 'revealed' : 'wrapped');
    setZoomPhoto(null);
  }, [letter, startUnwrapped]);

  if (!letter) return null;

  const theme = GIFT_THEME_META[letter.gift_theme] || GIFT_THEME_META.strawberry;
  const formattedDate = new Date(letter.sent_at).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  function handleUnwrap() {
    if (stage !== 'wrapped' || !letter) return;
    setStage('opening');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([60, 40, 80, 40, 180]);
      } catch {
        // Ignore unsupported browsers
      }
    }
    setTimeout(() => {
      setStage('revealed');
      if (!letter.opened_at) {
        onMarkOpened(letter);
      }
    }, 820);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#2D2926]/60 backdrop-blur-[3px] flex items-center justify-center p-4 animate-scrim-fade"
      onClick={stage === 'revealed' ? onClose : undefined}
    >
      {stage !== 'revealed' ? (
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-sm bg-[#FFFDF9] border border-[#EAE2D6] rounded-[32px] p-6 text-center shadow-2xl overflow-visible"
        >
          <span
            style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide mb-3"
          >
            <Sparkles className="w-3 h-3" />
            {letter.occasion_label}
          </span>

          <h2 className="text-lg font-bold text-[#2D2926]">
            A gift from {senderAvatar} {senderName}
          </h2>
          <p className="text-xs text-[#7C726A] mt-1">
            {stage === 'opening'
              ? 'Unwrapping your letter...'
              : 'Tap the gift box to unwrap your special letter & Polaroids.'}
          </p>

          {/* Animated Gift Box */}
          <div className="relative flex items-center justify-center py-9">
            {/* Confetti burst */}
            {stage === 'opening' &&
              CONFETTI_BURSTS.map((c, idx) => (
                <span
                  key={idx}
                  aria-hidden="true"
                  style={
                    {
                      '--tx': c.tx,
                      '--ty': c.ty,
                      '--r': c.r,
                      animationDelay: c.delay,
                    } as React.CSSProperties
                  }
                  className="pointer-events-none absolute text-xl animate-gift-confetti"
                >
                  {c.emoji}
                </span>
              ))}

            <button
              type="button"
              onClick={handleUnwrap}
              aria-label="Unwrap gift letter"
              className={`relative w-36 h-32 focus:outline-none transition-transform ${
                stage === 'wrapped'
                  ? 'animate-gift-wiggle cursor-pointer hover:scale-105 active:scale-95'
                  : ''
              }`}
            >
              {/* Bow */}
              <div
                className={`absolute -top-6 left-1/2 -translate-x-1/2 flex items-end justify-center z-20 ${
                  stage === 'opening' ? 'animate-gift-lid-pop' : ''
                }`}
              >
                <span
                  style={{ backgroundColor: theme.ribbonBg }}
                  className="w-7 h-5 rounded-full -rotate-18 -mr-1 shadow-xs"
                />
                <span
                  style={{ backgroundColor: theme.ribbonBg }}
                  className="w-4 h-4 rounded-full z-10 border-2 border-white/40"
                />
                <span
                  style={{ backgroundColor: theme.ribbonBg }}
                  className="w-7 h-5 rounded-full rotate-18 -ml-1 shadow-xs"
                />
              </div>

              {/* Lid */}
              <div
                style={{
                  backgroundColor: theme.lidBg,
                  borderColor: theme.boxBorder,
                }}
                className={`absolute top-0 inset-x-0 h-9 rounded-2xl border-2 shadow-sm z-10 overflow-hidden ${
                  stage === 'opening' ? 'animate-gift-lid-pop' : ''
                }`}
              >
                <span
                  style={{ backgroundColor: theme.ribbonBg }}
                  className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-6"
                />
              </div>

              {/* Box Body */}
              <div
                style={{
                  backgroundColor: theme.boxBg,
                  borderColor: theme.boxBorder,
                }}
                className="absolute top-7 inset-x-2 bottom-0 rounded-b-2xl rounded-t-md border-2 shadow-inner overflow-hidden flex items-center justify-center"
              >
                <span
                  style={{ backgroundColor: theme.ribbonBg }}
                  className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-6"
                />
                <span
                  style={{ backgroundColor: theme.ribbonBg }}
                  className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-4 opacity-85"
                />
                <Heart className="relative z-10 w-6 h-6 fill-white text-white drop-shadow-xs" />
              </div>
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={stage === 'opening'}
              onClick={handleUnwrap}
              className="w-full min-h-[46px] rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition disabled:opacity-70"
            >
              <Gift className="w-4 h-4 text-[#F4A5AE]" />
              {stage === 'opening' ? 'Opening...' : 'Tap to Unwrap'}
            </button>
            {stage === 'wrapped' && (
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 text-xs font-semibold text-[#7C726A] hover:text-[#2D2926]"
              >
                Open Later
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-md max-h-[88dvh] bg-[#FFFDF9] border border-[#EAE2D6] rounded-[30px] shadow-2xl flex flex-col overflow-hidden animate-letter-unfold"
        >
          {/* Stationery Ribbon Header */}
          <div
            style={{ backgroundColor: theme.boxBg, borderColor: theme.boxBorder }}
            className="px-5 py-3.5 border-b flex items-center justify-between gap-2 shrink-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                style={{ backgroundColor: theme.ribbonBg }}
                className="w-8 h-8 rounded-full flex items-center justify-center text-white shadow-xs shrink-0"
              >
                <Heart className="w-4 h-4 fill-white" />
              </span>
              <div className="min-w-0">
                <p
                  style={{ color: theme.badgeText }}
                  className="text-[10px] font-bold uppercase tracking-wider truncate"
                >
                  {letter.occasion_label} · {formattedDate}
                </p>
                <h2 className="text-sm font-bold text-[#2D2926] truncate">
                  {letter.title}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close letter"
              className="w-9 h-9 rounded-full bg-[#FFFDF9]/85 border border-[#EAE2D6] text-[#7C726A] flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Letter + Polaroids */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 bg-[#FAF7F2]/50">
            <div className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-4 shadow-2xs">
              <p className="text-sm text-[#2D2926] leading-relaxed whitespace-pre-wrap break-words">
                {letter.body}
              </p>
              <p className="font-hand text-xl text-[#7C726A] text-right mt-4">
                — {senderAvatar} {senderName}
              </p>
            </div>

            {letter.photos.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#7C726A] px-1">
                  Polaroid Memories ({letter.photos.length})
                </p>
                <div
                  className={`grid gap-3 px-1 pb-2 ${
                    letter.photos.length === 1 ? 'grid-cols-1 max-w-[240px] mx-auto' : 'grid-cols-2'
                  }`}
                >
                  {letter.photos.map((photo) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => photo.signedUrl && setZoomPhoto(photo)}
                      style={{ transform: `rotate(${photo.rotation}deg)` }}
                      className="bg-white p-2 pb-5 rounded-sm border border-[#E5DDD0] shadow-[0_8px_18px_-8px_rgba(45,41,38,0.28)] hover:scale-[1.03] transition-transform text-left"
                    >
                      <div className="aspect-[4/3] w-full bg-[#F3ECE2] overflow-hidden">
                        {photo.signedUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={photo.signedUrl}
                            alt={photo.caption || 'Polaroid memory'}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-[#7C726A]">
                            Loading...
                          </div>
                        )}
                      </div>
                      <p className="font-hand text-base text-[#2D2926] text-center leading-tight mt-2 min-h-[1.25rem] truncate">
                        {photo.caption || ' '}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[#EAE2D6] bg-[#FFFDF9] flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] text-[#7C726A]">
              Saved in Fridge → Letters 🧲
            </span>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#2D2926] text-[#FAF7F2] text-xs font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Polaroid Lightbox */}
      {zoomPhoto && zoomPhoto.signedUrl && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setZoomPhoto(null);
          }}
          className="fixed inset-0 z-60 bg-[#2D2926]/85 flex items-center justify-center p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white p-3 pb-7 rounded-sm shadow-2xl"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomPhoto.signedUrl}
              alt={zoomPhoto.caption || 'Polaroid memory'}
              className="w-full max-h-[65dvh] object-contain bg-[#FAF7F2]"
            />
            {zoomPhoto.caption && (
              <p className="font-hand text-2xl text-[#2D2926] text-center mt-3">
                {zoomPhoto.caption}
              </p>
            )}
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              className="mt-4 w-full min-h-[40px] rounded-xl bg-[#2D2926] text-white text-xs font-semibold"
            >
              Close Photo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
