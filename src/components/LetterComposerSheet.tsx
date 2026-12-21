'use client';

import { useRef, useState } from 'react';
import { Gift, ImagePlus, Lock, Sparkles, X } from 'lucide-react';
import { AdaptiveSheet } from '@/components/AdaptiveSheet';
import { compressImageFile } from '@/lib/canvas';
import {
  GIFT_THEME_META,
  MAX_LETTER_PHOTOS,
  OCCASION_PRESETS,
  POLAROID_ROTATIONS,
  validateLetterDraft,
} from '@/lib/letters';
import type { GiftTheme, LetterDeliveryMode } from '@/types/mochi';

export interface DraftPolaroidPhoto {
  id: string;
  blob: Blob;
  previewUrl: string;
  caption: string;
  rotation: number;
}

export interface LetterComposerSubmitPayload {
  title: string;
  occasion_label: string;
  body: string;
  gift_theme: GiftTheme;
  delivery_mode: LetterDeliveryMode;
  photos: DraftPolaroidPhoto[];
}

interface LetterComposerSheetProps {
  open: boolean;
  onClose: () => void;
  partnerHasWaitingLetter?: boolean;
  partnerName?: string | null;
  onSendLetter: (payload: LetterComposerSubmitPayload) => Promise<{ ok: boolean; message?: string }>;
}

const GIFT_THEMES: GiftTheme[] = ['strawberry', 'matcha', 'butter', 'lavender'];

export function LetterComposerSheet({
  open,
  onClose,
  partnerHasWaitingLetter = false,
  partnerName = null,
  onSendLetter,
}: LetterComposerSheetProps) {
  const [occasion, setOccasion] = useState<string>('Anniversary');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [giftTheme, setGiftTheme] = useState<GiftTheme>('strawberry');
  const [deliveryMode, setDeliveryMode] = useState<LetterDeliveryMode>('instant');
  const [photos, setPhotos] = useState<DraftPolaroidPhoto[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function resetForm() {
    photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setOccasion('Anniversary');
    setTitle('');
    setBody('');
    setGiftTheme('strawberry');
    setDeliveryMode('instant');
    setPhotos([]);
    setError(null);
  }

  async function handlePickPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = MAX_LETTER_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(`You can add up to ${MAX_LETTER_PHOTOS} Polaroid photos.`);
      return;
    }

    setError(null);
    setCompressing(true);
    try {
      const selected = files.slice(0, remaining);
      const added: DraftPolaroidPhoto[] = [];
      for (let i = 0; i < selected.length; i += 1) {
        const compressed = await compressImageFile(selected[i], 1024);
        const slotIdx = photos.length + i;
        added.push({
          id: `lp-${Date.now()}-${i}`,
          blob: compressed.blob,
          previewUrl: compressed.dataUrl,
          caption: '',
          rotation: POLAROID_ROTATIONS[slotIdx % POLAROID_ROTATIONS.length],
        });
      }
      setPhotos((prev) => [...prev, ...added].slice(0, MAX_LETTER_PHOTOS));
    } catch {
      setError('Could not process one of the images. Try another photo.');
    } finally {
      setCompressing(false);
    }
  }

  function handleRemovePhoto(id: string) {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  }

  function handleUpdateCaption(id: string, caption: string) {
    setPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, caption: caption.slice(0, 60) } : p))
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const validationError = validateLetterDraft({
      title,
      body,
      photosCount: photos.length,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const result = await onSendLetter({
        title: title.trim(),
        occasion_label: occasion.trim() || 'Anniversary',
        body: body.trim(),
        gift_theme: giftTheme,
        delivery_mode: deliveryMode,
        photos,
      });
      if (!result.ok) {
        setError(result.message || 'Could not send your letter right now.');
        return;
      }
      resetForm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AdaptiveSheet
      open={open}
      onClose={onClose}
      title="Write Anniversary Letter"
      maxWidthClass="max-w-md sm:max-w-lg"
      fixedHeight
    >
      <form onSubmit={handleSubmit} className="p-4 space-y-4">
        {partnerHasWaitingLetter && (
          <div className="rounded-2xl bg-[#FFF0F2] border border-[#F8CFD5] px-3.5 py-2.5 text-xs text-[#8F2D3B] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#E46E7D] shrink-0" />
            <span>
              <strong>{partnerName || 'Your partner'}</strong> already wrapped a letter for you! Sending yours will unlock both gifts together.
            </span>
          </div>
        )}

        {/* Occasion pills */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold uppercase tracking-wide text-[#7C726A]">
            Occasion
          </label>
          <div className="flex flex-wrap gap-1.5">
            {OCCASION_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setOccasion(preset)}
                className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
                  occasion === preset
                    ? 'bg-[#2D2926] text-[#FAF7F2] border-[#2D2926]'
                    : 'bg-[#FFFDF9] text-[#2D2926] border-[#EAE2D6]'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Title */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold uppercase tracking-wide text-[#7C726A]">
            Letter Title
          </label>
          <input
            type="text"
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Happy 1st Anniversary, my love!"
            className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-2xl bg-[#FFFDF9] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
          />
        </div>

        {/* Gift wrap theme */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold uppercase tracking-wide text-[#7C726A]">
            Gift Wrap Color
          </label>
          <div className="grid grid-cols-4 gap-2">
            {GIFT_THEMES.map((key) => {
              const meta = GIFT_THEME_META[key];
              const active = giftTheme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setGiftTheme(key)}
                  style={{
                    backgroundColor: meta.boxBg,
                    borderColor: active ? meta.ribbonBg : meta.boxBorder,
                  }}
                  className={`py-2 px-2 rounded-2xl border-2 text-[11px] font-bold text-[#2D2926] flex flex-col items-center gap-1 transition ${
                    active ? 'scale-[1.03] shadow-xs' : 'opacity-80'
                  }`}
                >
                  <span
                    style={{ backgroundColor: meta.ribbonBg }}
                    className="w-4 h-4 rounded-full"
                  />
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Delivery mode */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-bold uppercase tracking-wide text-[#7C726A]">
            How Should It Open?
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDeliveryMode('instant')}
              className={`p-2.5 rounded-2xl border text-left transition ${
                deliveryMode === 'instant'
                  ? 'bg-[#FFFDF9] border-[#2D2926] ring-1 ring-[#2D2926]'
                  : 'bg-[#FAF7F2] border-[#EAE2D6]'
              }`}
            >
              <p className="text-xs font-bold text-[#2D2926] flex items-center gap-1">
                <Gift className="w-3.5 h-3.5 text-[#E46E7D]" />
                Instant Gift
              </p>
              <p className="text-[10px] text-[#7C726A] leading-snug mt-0.5">
                Partner unwraps it right away.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setDeliveryMode('wait_together')}
              className={`p-2.5 rounded-2xl border text-left transition ${
                deliveryMode === 'wait_together'
                  ? 'bg-[#FFFDF9] border-[#2D2926] ring-1 ring-[#2D2926]'
                  : 'bg-[#FAF7F2] border-[#EAE2D6]'
              }`}
            >
              <p className="text-xs font-bold text-[#2D2926] flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-[#4D8B6F]" />
                Open Together
              </p>
              <p className="text-[10px] text-[#7C726A] leading-snug mt-0.5">
                Unlocks once both send a letter.
              </p>
            </button>
          </div>
        </div>

        {/* Letter body */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#7C726A]">
              Your Letter
            </label>
            <span className="text-[10px] text-[#7C726A]">{body.length}/6000</span>
          </div>
          <textarea
            rows={6}
            required
            maxLength={6000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write everything you want them to remember..."
            className="w-full px-3.5 py-2.5 text-sm rounded-2xl bg-[#FFFDF9] border border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE] resize-y leading-relaxed"
          />
        </div>

        {/* 4-Slot Polaroid Photo Picker */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#7C726A]">
              Polaroid Photos ({photos.length}/{MAX_LETTER_PHOTOS})
            </label>
            {photos.length < MAX_LETTER_PHOTOS && (
              <button
                type="button"
                disabled={compressing}
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1 rounded-xl bg-[#FFFDF9] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926] flex items-center gap-1 hover:border-[#F4A5AE] disabled:opacity-50"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#E46E7D]" />
                {compressing ? 'Adding...' : 'Add Photo'}
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handlePickPhotos}
              className="hidden"
            />
          </div>

          {photos.length === 0 ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-5 rounded-2xl border-2 border-dashed border-[#DFD5C6] bg-[#FFFDF9] text-center hover:border-[#F4A5AE] transition"
            >
              <ImagePlus className="w-5 h-5 text-[#7C726A] mx-auto mb-1" />
              <p className="text-xs font-semibold text-[#2D2926]">
                Add up to 4 Polaroid photos (optional)
              </p>
              <p className="text-[10px] text-[#7C726A] mt-0.5">
                Framed in tilted Polaroid style with handwritten captions
              </p>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-3 pt-1">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  style={{ transform: `rotate(${photo.rotation}deg)` }}
                  className="relative bg-white p-2 pb-2.5 rounded-sm border border-[#E5DDD0] shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(photo.id)}
                    aria-label="Remove Polaroid photo"
                    className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#2D2926] text-white flex items-center justify-center shadow-xs z-10"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <div className="aspect-[4/3] w-full bg-[#FAF7F2] overflow-hidden mb-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.previewUrl}
                      alt="Polaroid preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <input
                    type="text"
                    maxLength={60}
                    value={photo.caption}
                    onChange={(e) => handleUpdateCaption(photo.id, e.target.value)}
                    placeholder="Caption..."
                    className="w-full font-hand text-base text-center text-[#2D2926] bg-transparent border-b border-dashed border-[#EAE2D6] focus:outline-none focus:border-[#F4A5AE]"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {error && (
          <p className="text-xs text-[#C74B5B] bg-[#FFF0F2] border border-[#F8CFD5] rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || compressing}
          className="w-full min-h-[48px] py-3 rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition disabled:opacity-60"
        >
          <Gift className="w-4 h-4 text-[#F4A5AE]" />
          {submitting
            ? 'Wrapping & sending...'
            : deliveryMode === 'wait_together' && !partnerHasWaitingLetter
            ? 'Wrap & Wait to Open Together'
            : 'Wrap & Send Gift'}
        </button>
      </form>
    </AdaptiveSheet>
  );
}
