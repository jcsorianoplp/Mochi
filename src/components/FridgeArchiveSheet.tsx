'use client';

import { useEffect, useState } from 'react';
import {
  Download,
  Gift,
  Heart,
  Image as ImageIcon,
  Lock,
  MailOpen,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import { AdaptiveSheet } from '@/components/AdaptiveSheet';
import { GIFT_THEME_META, isLetterLockedForUser } from '@/lib/letters';
import { formatRelativeTime } from '@/lib/time';
import type {
  AnniversaryLetter,
  DoodleArchiveItem,
  RoomMember,
} from '@/types/mochi';

interface FridgeArchiveSheetProps {
  open: boolean;
  onClose: () => void;
  archive: DoodleArchiveItem[];
  letters: AnniversaryLetter[];
  me: RoomMember;
  partner: RoomMember | null;
  initialTab?: 'fridge' | 'letters';
  onDeleteArchive: (item: DoodleArchiveItem) => Promise<void>;
  onOpenComposer: () => void;
  onOpenLetter: (letter: AnniversaryLetter, replayGift: boolean) => void;
  onUnlockLetterNow: (letter: AnniversaryLetter) => Promise<void>;
  onDeleteLetter: (letter: AnniversaryLetter) => Promise<void>;
}

export function FridgeArchiveSheet({
  open,
  onClose,
  archive,
  letters,
  me,
  partner,
  initialTab = 'fridge',
  onDeleteArchive,
  onOpenComposer,
  onOpenLetter,
  onUnlockLetterNow,
  onDeleteLetter,
}: FridgeArchiveSheetProps) {
  const [tab, setTab] = useState<'fridge' | 'letters'>(initialTab);
  const [selectedItem, setSelectedItem] = useState<DoodleArchiveItem | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [initialTab, open]);

  const unopenedCount = letters.filter(
    (l) => l.sender_id !== me.user_id && Boolean(l.unlocked_at) && !l.opened_at
  ).length;

  return (
    <>
      <AdaptiveSheet
        open={open}
        onClose={onClose}
        title="Fridge Archive & Letters"
        maxWidthClass="max-w-md sm:max-w-xl"
        fixedHeight
        headerSlot={
          <div className="flex items-center gap-1.5 bg-[#F3ECE2] p-1 rounded-2xl w-fit">
            <button
              type="button"
              onClick={() => setTab('fridge')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                tab === 'fridge'
                  ? 'bg-[#FFFDF9] text-[#2D2926] shadow-2xs'
                  : 'text-[#7C726A]'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Fridge ({archive.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('letters')}
              className={`relative px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                tab === 'letters'
                  ? 'bg-[#FFFDF9] text-[#2D2926] shadow-2xs'
                  : 'text-[#7C726A]'
              }`}
            >
              <Heart className="w-3.5 h-3.5 text-[#E46E7D]" />
              Letters ({letters.length})
              {unopenedCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-[#E46E7D] animate-pulse" />
              )}
            </button>
          </div>
        }
      >
        <div className="p-4">
          {tab === 'fridge' ? (
            archive.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center px-6 py-12">
                <span className="text-4xl mb-2">🧲</span>
                <p className="text-sm font-bold text-[#2D2926]">Your Fridge is empty</p>
                <p className="text-xs text-[#7C726A] mt-1">
                  Switch the canvas to <strong>Draw</strong> and tap{' '}
                  <strong>Save to Fridge</strong> to pin favorite doodles here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {archive.map((item) => (
                  <div
                    key={item.id}
                    className="bg-[#FFFDF9] border border-[#EAE2D6] rounded-2xl p-2 shadow-2xs flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="aspect-[4/3] rounded-xl overflow-hidden bg-[#FAF7F2] border border-[#EAE2D6]/60 mb-2"
                    >
                      {item.signedUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.signedUrl}
                          alt={item.caption || 'Saved Mochi doodle'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-xs text-[#7C726A]">
                          Loading...
                        </div>
                      )}
                    </button>
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[10px] font-medium text-[#7C726A]">
                        {formatRelativeTime(item.created_at)}
                      </span>
                      <div className="flex items-center gap-1">
                        {item.signedUrl && (
                          <a
                            href={item.signedUrl}
                            download={`mochi-${item.created_at.slice(0, 10)}.png`}
                            aria-label="Download doodle"
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#7C726A] hover:text-[#2D2926]"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteArchive(item)}
                          aria-label="Delete saved doodle"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#7C726A] hover:text-[#C74B5B]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-3">
              {/* Primary CTA to write a new anniversary letter */}
              <button
                type="button"
                onClick={onOpenComposer}
                className="w-full min-h-[46px] px-4 py-3 rounded-2xl bg-[#2D2926] text-[#FAF7F2] text-xs font-bold flex items-center justify-center gap-2 shadow-xs active:scale-[0.99] transition"
              >
                <Plus className="w-4 h-4 text-[#F4A5AE]" />
                Write Anniversary Letter &amp; Polaroids 💌
              </button>

              {letters.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center px-6 py-10">
                  <span className="text-4xl mb-2">🎁</span>
                  <p className="text-sm font-bold text-[#2D2926]">
                    No keepsake letters yet
                  </p>
                  <p className="text-xs text-[#7C726A] mt-1">
                    Write a heartfelt letter with up to 4 Polaroid photos—your partner will unwrap it like a gift, and it stays saved right here forever.
                  </p>
                </div>
              ) : (
                letters.map((letter) => {
                  const isMine = letter.sender_id === me.user_id;
                  const lockedForMe = isLetterLockedForUser(letter, me.user_id);
                  const waitingForPartner = isMine && !letter.unlocked_at;
                  const isUnopenedGift =
                    !isMine && Boolean(letter.unlocked_at) && !letter.opened_at;
                  const theme =
                    GIFT_THEME_META[letter.gift_theme] || GIFT_THEME_META.strawberry;
                  const senderLabel = isMine
                    ? `${me.avatar_emoji} You`
                    : `${partner?.avatar_emoji || '🍓'} ${partner?.display_name || 'Partner'}`;
                  const dateLabel = new Date(letter.sent_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  });

                  if (lockedForMe) {
                    return (
                      <article
                        key={letter.id}
                        style={{
                          backgroundColor: theme.boxBg,
                          borderColor: theme.boxBorder,
                        }}
                        className="border-2 rounded-2xl p-4 shadow-2xs space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            style={{
                              backgroundColor: theme.ribbonBg,
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase text-white"
                          >
                            <Lock className="w-2.5 h-2.5" />
                            Open Together
                          </span>
                          <span className="text-[11px] font-semibold text-[#7C726A]">
                            {dateLabel}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-[#2D2926]">
                          🎁 Sealed Gift from {senderLabel}
                        </p>
                        <p className="text-xs text-[#7C726A] leading-snug">
                          Write and send your own letter to unlock and unwrap both gifts together!
                        </p>
                        <button
                          type="button"
                          onClick={onOpenComposer}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#2D2926] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Gift className="w-3.5 h-3.5 text-[#F4A5AE]" />
                          Write My Letter to Unlock
                        </button>
                      </article>
                    );
                  }

                  return (
                    <article
                      key={letter.id}
                      style={{
                        borderColor: isUnopenedGift ? theme.ribbonBg : '#EAE2D6',
                      }}
                      className={`bg-[#FFFDF9] rounded-2xl p-3.5 shadow-2xs space-y-2.5 ${
                        isUnopenedGift ? 'border-2' : 'border'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap mb-1">
                            <span
                              style={{
                                backgroundColor: theme.badgeBg,
                                color: theme.badgeText,
                              }}
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase"
                            >
                              {letter.occasion_label}
                            </span>
                            <span className="text-[10px] font-semibold text-[#7C726A]">
                              From {senderLabel} · {dateLabel}
                            </span>
                            {waitingForPartner && (
                              <span className="px-2 py-0.5 rounded-full bg-[#FFF8D6] text-[#8B6415] text-[10px] font-bold inline-flex items-center gap-1">
                                <Lock className="w-2.5 h-2.5" />
                                Waiting to open together
                              </span>
                            )}
                            {isUnopenedGift && (
                              <span className="px-2 py-0.5 rounded-full bg-[#FFF0F2] text-[#B84A5B] text-[10px] font-bold animate-pulse">
                                New Gift!
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-bold text-[#2D2926] truncate">
                            {letter.title}
                          </h3>
                        </div>

                        {isMine && (
                          <button
                            type="button"
                            onClick={() => onDeleteLetter(letter)}
                            aria-label="Delete letter"
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#7C726A] hover:text-[#C74B5B] shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <p className="text-xs text-[#7C726A] line-clamp-2 leading-relaxed">
                        {letter.body}
                      </p>

                      {/* Mini Polaroid thumbnail strip */}
                      {letter.photos.length > 0 && (
                        <div className="flex items-center gap-2 pt-0.5 overflow-x-auto no-scrollbar">
                          {letter.photos.map((photo) => (
                            <div
                              key={photo.id}
                              style={{ transform: `rotate(${photo.rotation}deg)` }}
                              className="w-12 h-14 bg-white p-1 pb-2.5 rounded-[2px] border border-[#E5DDD0] shadow-xs shrink-0"
                            >
                              {photo.signedUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={photo.signedUrl}
                                  alt={photo.caption || 'Polaroid'}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full bg-[#F3ECE2]" />
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {isUnopenedGift ? (
                          <button
                            type="button"
                            onClick={() => onOpenLetter(letter, true)}
                            className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#2D2926] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                          >
                            <Gift className="w-3.5 h-3.5 text-[#F4A5AE]" />
                            Unwrap Gift
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenLetter(letter, false)}
                              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#2D2926] text-white text-xs font-semibold flex items-center gap-1.5"
                            >
                              <MailOpen className="w-3.5 h-3.5 text-[#F4A5AE]" />
                              Read Letter
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenLetter(letter, true)}
                              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs font-semibold text-[#2D2926] flex items-center gap-1.5"
                            >
                              <Gift className="w-3.5 h-3.5 text-[#E46E7D]" />
                              Replay Gift
                            </button>
                          </>
                        )}

                        {waitingForPartner && (
                          <button
                            type="button"
                            onClick={() => onUnlockLetterNow(letter)}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FFF8D6] border border-[#F2DC96] text-xs font-semibold text-[#6E5312] flex items-center gap-1.5"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            Unlock Now
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          )}
        </div>
      </AdaptiveSheet>

      {/* Doodle Lightbox */}
      {selectedItem && selectedItem.signedUrl && (
        <div
          onClick={() => setSelectedItem(null)}
          className="fixed inset-0 z-60 bg-[#2D2926]/75 animate-scrim-fade flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#FFFDF9] rounded-3xl p-3 shadow-2xl animate-sheet-enter"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedItem.signedUrl}
              alt="Saved Mochi doodle"
              className="w-full rounded-2xl border border-[#EAE2D6]"
            />
            <div className="flex items-center justify-between pt-3 px-1">
              <span className="text-xs text-[#7C726A]">
                Saved {formatRelativeTime(selectedItem.created_at)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#2D2926] text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
